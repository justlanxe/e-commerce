import os
import uuid

import cloudinary
import cloudinary.uploader
from decouple import config
from django.core.files.storage import default_storage
from django.core.exceptions import ValidationError
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from orders.models import OrderItem, log_activity
from products.models import Product
from .models import Review, ReviewLike
from .serializers import ReviewSerializer, ReviewCreateSerializer, ReviewUpdateSerializer, ExternalReviewCreateSerializer


class ReviewViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing product reviews.
    - list: Public (filter by product_id query param)
    - create: Authenticated + verified purchase
    - update/destroy: Authenticated + review author only
    """
    serializer_class = ReviewSerializer

    # Actions anyone may call, signed in or not.
    PUBLIC_ACTIONS = frozenset({'list', 'retrieve', 'testimonials'})

    # Staff-only actions. This set is the ONLY thing that restricts them:
    # because this class overrides get_permissions(), DRF ignores the
    # `permission_classes=` kwarg on the @action decorators entirely, so a
    # decorator alone leaves an action open to any signed-in customer. Any new
    # admin action must be added here as well as decorated.
    ADMIN_ACTIONS = frozenset({
        'create_external',
        'list_all_reviews',
        'approve_review',
        'reject_review',
        'toggle_landing',
    })

    def get_permissions(self):
        if self.action in self.PUBLIC_ACTIONS:
            return [AllowAny()]
        if self.action in self.ADMIN_ACTIONS:
            return [IsAuthenticated(), IsAdminUser()]
        return [IsAuthenticated()]

    def get_queryset(self):
        """Filter reviews, optionally by product (supports slug or ID)"""
        queryset = Review.objects.filter(is_approved=True).select_related(
            'user',
            'user__profile',
            'product',
            'order_item',
        ).prefetch_related('likes', 'product__images')
        product_identifier = self.request.query_params.get('product_id')
        if product_identifier:
            # Try to resolve slug to product ID
            try:
                # Check if it's numeric (product ID)
                product_id = int(product_identifier)
                queryset = queryset.filter(product_id=product_id)
            except ValueError:
                # It's a slug, resolve to product ID
                try:
                    product = Product.objects.get(slug=product_identifier)
                    queryset = queryset.filter(product_id=product.id)
                except Product.DoesNotExist:
                    # Return empty queryset if product not found
                    queryset = queryset.none()
        return queryset
    
    def list(self, request):
        """List reviews (public). Filter by ?product_id=<id>"""
        queryset = self.get_queryset()
        serializer = ReviewSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get a specific review"""
        try:
            review = Review.objects.select_related(
                'user',
                'user__profile',
                'product',
                'order_item',
            ).prefetch_related('likes').get(pk=pk, is_approved=True)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)
        
        serializer = ReviewSerializer(review, context={'request': request})
        return Response(serializer.data)
    
    def create(self, request):
        """Create a review for a verified purchase"""
        serializer = ReviewCreateSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        order_item_id = serializer.validated_data['order_item_id']
        try:
            order_item = OrderItem.objects.select_related('order', 'product').get(id=order_item_id)
        except OrderItem.DoesNotExist:
            return Response(
                {'error': 'Order item not found.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order_item.product is None:
            return Response(
                {'error': 'This product is no longer available and cannot be reviewed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        
        try:
            review = Review.objects.create(
                user=request.user,
                product=order_item.product,
                order_item=order_item,
                rating=serializer.validated_data['rating'],
                title=serializer.validated_data.get('title', ''),
                comment=serializer.validated_data['comment'],
                image_url=serializer.validated_data.get('image_url', ''),
                image_urls=serializer.validated_data.get('image_urls', []),
            )
        except ValidationError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        
        response_serializer = ReviewSerializer(review, context={'request': request})
        log_activity(
            activity_type='review',
            action='created',
            message=f"{request.user.get_full_name().strip() or request.user.username} submitted a {review.rating}-star review on {review.product.name if review.product else 'a product'}",
            user=request.user,
            status='info',
            target_type='Review',
            target_id=str(review.id),
        )
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)
    
    def update(self, request, pk=None):
        """Update a review (author only)"""
        try:
            review = Review.objects.get(pk=pk, user=request.user)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)
        
        serializer = ReviewUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        for field, value in serializer.validated_data.items():
            setattr(review, field, value)
        review.save()
        
        response_serializer = ReviewSerializer(review, context={'request': request})
        return Response(response_serializer.data)
    
    def destroy(self, request, pk=None):
        """Delete a review (author or admin only)"""
        try:
            # Admin can delete any review, regular user can only delete their own
            if request.user.is_staff:
                review = Review.objects.get(pk=pk)
            else:
                review = Review.objects.get(pk=pk, user=request.user)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)
        
        review_id = str(review.id)
        product_name = review.product.name if review.product else 'a product'
        review.delete()
        if request.user.is_staff:
            log_activity(
                activity_type='review',
                action='deleted',
                message=f"Admin deleted review on {product_name}",
                user=request.user,
                status='warning',
                target_type='Review',
                target_id=review_id,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['get'], url_path='my-reviews')
    def my_reviews(self, request):
        """Get all reviews by the authenticated user"""
        reviews = Review.objects.filter(user=request.user).select_related(
            'user__profile',
            'product',
            'order_item',
        ).prefetch_related('likes')
        serializer = ReviewSerializer(reviews, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='testimonials')
    def testimonials(self, request):
        """List approved testimonials flagged for the landing page."""
        queryset = Review.objects.filter(
            is_approved=True,
            show_on_landing=True,
        ).select_related(
            'user',
            'user__profile',
            'product',
            'order_item',
        ).prefetch_related('likes', 'product__images').order_by('-updated_at', '-created_at')
        serializer = ReviewSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'], url_path='reviewable')
    def reviewable_items(self, request):
        """Get order items that the user can still review (delivered + not yet reviewed)"""
        from orders.serializers import OrderItemSerializer
        from orders.models import Order
        
        # Get delivered orders for this user
        delivered_orders = Order.objects.filter(user=request.user, status='delivered')
        
        # Get order items from delivered orders that don't have reviews yet
        reviewable = OrderItem.objects.filter(
            order__in=delivered_orders,
            review__isnull=True,
            product__isnull=False,
        ).select_related('product', 'variant', 'order')
        
        serializer = OrderItemSerializer(reviewable, many=True)
        return Response(serializer.data)

    @action(
        detail=False,
        methods=['post'],
        url_path='upload-image',
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_image(self, request):
        """Upload an optional review image and return its public URL."""
        image = request.FILES.get('image')

        if not image:
            return Response(
                {'error': 'Image file is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = getattr(image, 'content_type', '') or ''
        if not content_type.startswith('image/'):
            return Response(
                {'error': 'Only image files are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_size = 5 * 1024 * 1024
        if image.size > max_size:
            return Response(
                {'error': 'Image must be 5MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        extension = (os.path.splitext(image.name)[1].lower() or '.jpg').lstrip('.')
        public_id = f"reviews/{request.user.id}/{uuid.uuid4().hex}"

        image_url = None
        try:
            cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
            api_key = config("CLOUDINARY_API_KEY", default="").strip()
            api_secret = config("CLOUDINARY_API_SECRET", default="").strip()
            has_url = bool(config("CLOUDINARY_URL", default="").strip())
            if has_url:
                cloudinary.config(secure=True)
            elif cloud_name and api_key and api_secret:
                cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
            else:
                raise RuntimeError("Cloudinary not configured")

            result = cloudinary.uploader.upload(image, public_id=public_id, overwrite=True, resource_type="image")
            image_url = result.get("secure_url", "")
        except Exception:
            pass

        if not image_url:
            file_name = f"{public_id}.{extension}"
            saved_path = default_storage.save(file_name, image)
            image_url = request.build_absolute_uri(default_storage.url(saved_path))

        return Response({'image_url': image_url}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='like')
    def like_review(self, request, pk=None):
        """Toggle like/unlike on a review."""
        try:
            review = Review.objects.get(pk=pk, is_approved=True)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)

        existing_like = ReviewLike.objects.filter(review=review, user=request.user).first()
        if existing_like:
            existing_like.delete()
            liked = False
        else:
            ReviewLike.objects.create(review=review, user=request.user)
            liked = True

        likes_count = ReviewLike.objects.filter(review=review).count()
        return Response(
            {
                'liked': liked,
                'liked_by_current_user': liked,
                'likes_count': likes_count,
            },
            status=status.HTTP_200_OK,
        )
    
    # Admin-only actions
    @action(detail=False, methods=['post'], url_path='admin/create-external', permission_classes=[IsAdminUser])
    def create_external(self, request):
        """Create an externally-imported review (admin only — for Lazada / Shopee reviews)"""
        serializer = ExternalReviewCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data

        try:
            product = Product.objects.get(name__iexact=data['product_name'])
        except Product.DoesNotExist:
            return Response(
                {'error': f"Product '{data['product_name']}' not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Product.MultipleObjectsReturned:
            product = Product.objects.filter(name__iexact=data['product_name']).first()

        image_urls = data.get('image_urls', [])
        review = Review.objects.create(
            user=request.user,
            product=product,
            external_reviewer_name=data['user_name'],
            rating=data['rating'],
            title=data.get('title', ''),
            comment=data['comment'],
            image_url=image_urls[0] if image_urls else '',
            image_urls=image_urls,
            is_approved=True,
        )

        response_serializer = ReviewSerializer(review, context={'request': request})
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='admin/all', permission_classes=[IsAdminUser])
    def list_all_reviews(self, request):
        """Get all reviews (including unapproved) for admin management"""
        # `product__images` matters: ReviewSerializer.get_product_image_url
        # walks product.images for every row, which is an extra query per
        # review without it. The public list queryset already prefetches it.
        queryset = Review.objects.all().select_related(
            'user',
            'user__profile',
            'product',
            'order_item',
        ).prefetch_related('likes', 'product__images').order_by('-created_at')
        serializer = ReviewSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'], url_path='admin/approve', permission_classes=[IsAdminUser])
    def approve_review(self, request, pk=None):
        """Approve a review (admin only)"""
        try:
            review = Review.objects.get(pk=pk)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)
        
        review.is_approved = True
        review.save()
        log_activity(
            activity_type='review',
            action='approved',
            message=f"Review on {review.product.name if review.product else 'a product'} approved",
            user=request.user,
            status='success',
            target_type='Review',
            target_id=str(review.id),
        )
        serializer = ReviewSerializer(review, context={'request': request})
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'], url_path='admin/reject', permission_classes=[IsAdminUser])
    def reject_review(self, request, pk=None):
        """Reject a review (admin only)"""
        try:
            review = Review.objects.get(pk=pk)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)
        
        review.is_approved = False
        review.show_on_landing = False
        review.save()
        log_activity(
            activity_type='review',
            action='rejected',
            message=f"Review on {review.product.name if review.product else 'a product'} rejected",
            user=request.user,
            status='warning',
            target_type='Review',
            target_id=str(review.id),
        )
        serializer = ReviewSerializer(review, context={'request': request})
        return Response(serializer.data)

    @action(
        detail=True,
        methods=['post'],
        url_path='admin/toggle-landing',
        permission_classes=[IsAdminUser],
    )
    def toggle_landing(self, request, pk=None):
        """Toggle whether an approved review appears in landing testimonials."""
        try:
            review = Review.objects.get(pk=pk)
        except Review.DoesNotExist:
            return Response({'error': 'Review not found'}, status=status.HTTP_404_NOT_FOUND)

        if not review.is_approved:
            return Response(
                {'error': 'Only approved reviews can be shown on the landing page.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        review.show_on_landing = not review.show_on_landing
        review.save(update_fields=['show_on_landing', 'updated_at'])

        serializer = ReviewSerializer(review, context={'request': request})
        return Response(serializer.data)
