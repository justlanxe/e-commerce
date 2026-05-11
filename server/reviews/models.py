from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator
from django.contrib.auth.models import User
from products.models import Product
from orders.models import OrderItem


class Review(models.Model):
    """
    Product reviews tied to verified purchases.
    One review per order item — users can review the same product multiple times 
    if they ordered it in separate orders.
    """
    
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reviews')
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='reviews')
    order_item = models.OneToOneField(
        OrderItem, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='review',
        help_text="The order item this review is for (verified purchase)"
    )
    
    # Review content
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        help_text="Rating from 1 to 5 stars"
    )
    title = models.CharField(max_length=200, blank=True, default='')
    comment = models.TextField()
    image_url = models.URLField(max_length=500, blank=True, default='',
                                help_text="Optional review photo URL")
    image_urls = models.JSONField(
        default=list,
        blank=True,
        help_text="Optional list of up to 5 review photo URLs",
    )
    
    # External review support (Lazada / Shopee imports)
    external_reviewer_name = models.CharField(
        max_length=200,
        blank=True,
        default='',
        help_text="Display name for externally imported reviews (overrides user.get_full_name)",
    )

    # Moderation
    is_approved = models.BooleanField(default=True, help_text="Set to False to hide this review")
    show_on_landing = models.BooleanField(
        default=False,
        help_text="If True, this approved review can appear in landing-page testimonials",
    )
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['product', '-created_at']),
            models.Index(fields=['user']),
            models.Index(fields=['is_approved']),
            models.Index(fields=['show_on_landing']),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'order_item'],
                name='unique_review_per_order_item',
                condition=models.Q(order_item__isnull=False),
            ),
        ]
    
    def __str__(self):
        return f"{self.user.username} - {self.product.name} ({self.rating}\u2605)"
    
    def clean(self):
        """Validate that the review is for a verified purchase"""
        from django.core.exceptions import ValidationError
        
        if self.order_item:
            # Ensure the order item belongs to this user
            if self.order_item.order.user != self.user:
                raise ValidationError("You can only review products from your own orders.")
            
            # Ensure the order is delivered
            if self.order_item.order.status != 'delivered':
                raise ValidationError("You can only review products from delivered orders.")
            
            # Ensure the order item matches the product
            if self.order_item.product and self.order_item.product != self.product:
                raise ValidationError("The order item does not match the product being reviewed.")
    
    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class ReviewLike(models.Model):
    """Tracks which users liked which reviews."""

    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name='likes')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='review_likes')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['review', 'user'],
                name='unique_review_like_per_user',
            ),
        ]
        indexes = [
            models.Index(fields=['review']),
            models.Index(fields=['user']),
        ]

    def __str__(self):
        return f"{self.user.username} liked review {self.review_id}"
