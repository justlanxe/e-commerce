from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny, IsAdminUser
from rest_framework.pagination import PageNumberPagination
from django.shortcuts import get_object_or_404
from .models import SavedDesign, DesignTemplate, DesignElement, SystemFont
from .serializers import (
	SavedDesignSerializer,
	SavedDesignListSerializer,
	SavedDesignCreateUpdateSerializer,
	DesignTemplateSerializer,
	DesignTemplateListSerializer,
	DesignTemplateCreateUpdateSerializer,
	DesignElementSerializer,
	DesignElementCreateUpdateSerializer,
	SystemFontSerializer,
	SystemFontListSerializer,
	SystemFontCreateSerializer,
)


class DesignPagination(PageNumberPagination):
	"""Pagination for design listings"""
	page_size = 12
	page_size_query_param = 'page_size'
	max_page_size = 100


class SavedDesignViewSet(viewsets.ViewSet):
	"""
	ViewSet for managing user's saved designs.
	Provides CRUD operations for design management.
	"""
    
	permission_classes = [IsAuthenticated]
	pagination_class = DesignPagination
    
	def get_queryset(self):
		"""Return designs for the authenticated user"""
		return SavedDesign.objects.filter(user=self.request.user)
    
	def list(self, request):
		"""List all designs for the authenticated user"""
		queryset = self.get_queryset().order_by('-updated_at')

		product_type = (request.query_params.get('product_type') or '').strip()
		if product_type:
			queryset = queryset.filter(product_type=product_type)

		product_id = (request.query_params.get('product') or '').strip()
		if product_id:
			try:
				queryset = queryset.filter(product_id=int(product_id))
			except (TypeError, ValueError):
				queryset = queryset.none()

		paginator = DesignPagination()
		page = paginator.paginate_queryset(queryset, request)
		if page is not None:
			serializer = SavedDesignListSerializer(page, many=True)
			return paginator.get_paginated_response(serializer.data)
        
		serializer = SavedDesignListSerializer(queryset, many=True)
		return Response(serializer.data)
    
	def create(self, request):
		"""Create a new design for the authenticated user"""
		serializer = SavedDesignCreateUpdateSerializer(data=request.data)
		if serializer.is_valid():
			design = SavedDesign.objects.create(
				user=request.user,
				**serializer.validated_data
			)
			return Response(
				SavedDesignSerializer(design).data,
				status=status.HTTP_201_CREATED
			)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
	def retrieve(self, request, pk=None):
		"""Retrieve a specific design"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = SavedDesignSerializer(design)
		return Response(serializer.data)
    
	def update(self, request, pk=None):
		"""Update a specific design (full update)"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = SavedDesignCreateUpdateSerializer(design, data=request.data, partial=False)
		if serializer.is_valid():
			serializer.save()
			return Response(SavedDesignSerializer(design).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
	def partial_update(self, request, pk=None):
		"""Partial update of a specific design"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = SavedDesignCreateUpdateSerializer(design, data=request.data, partial=True)
		if serializer.is_valid():
			serializer.save()
			return Response(SavedDesignSerializer(design).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
	def destroy(self, request, pk=None):
		"""Delete a specific design"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		design.delete()
		return Response(
			{'message': 'Design deleted successfully'},
			status=status.HTTP_204_NO_CONTENT
		)
    
	@action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
	def drafts(self, request):
		"""Get all draft designs for the user"""
		drafts = self.get_queryset().filter(is_draft=True).order_by('-updated_at')
        
		paginator = DesignPagination()
		page = paginator.paginate_queryset(drafts, request)
		if page is not None:
			serializer = SavedDesignListSerializer(page, many=True)
			return paginator.get_paginated_response(serializer.data)
        
		serializer = SavedDesignListSerializer(drafts, many=True)
		return Response(serializer.data)
    
	@action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
	def published(self, request):
		"""Get all published (non-draft) designs for the user"""
		published = self.get_queryset().filter(is_draft=False).order_by('-updated_at')
        
		paginator = DesignPagination()
		page = paginator.paginate_queryset(published, request)
		if page is not None:
			serializer = SavedDesignListSerializer(page, many=True)
			return paginator.get_paginated_response(serializer.data)
        
		serializer = SavedDesignListSerializer(published, many=True)
		return Response(serializer.data)
    
	@action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
	def publish(self, request, pk=None):
		"""Publish a draft design (mark as not draft)"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		design.is_draft = False
		design.save()
		return Response(SavedDesignSerializer(design).data)
    
	@action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
	def unpublish(self, request, pk=None):
		"""Unpublish a design (mark as draft)"""
		design = get_object_or_404(self.get_queryset(), pk=pk)
		design.is_draft = True
		design.save()
		return Response(SavedDesignSerializer(design).data)


class DesignTemplateViewSet(viewsets.ViewSet):
	"""ViewSet for public template browsing and admin template management."""

	pagination_class = DesignPagination

	def get_permissions(self):
		if self.action in ['list', 'retrieve']:
			return [AllowAny()]
		return [IsAuthenticated(), IsAdminUser()]

	def get_queryset(self):
		queryset = DesignTemplate.objects.all().order_by('-updated_at')

		include_inactive = self.request.query_params.get('include_inactive') == '1'
		if not include_inactive or not self.request.user.is_authenticated or not self.request.user.is_staff:
			queryset = queryset.filter(is_active=True)

		product_type = (self.request.query_params.get('product_type') or '').strip()
		if product_type:
			queryset = queryset.filter(product_type=product_type)

		template_kind = (self.request.query_params.get('template_kind') or '').strip()
		if template_kind:
			queryset = queryset.filter(template_kind=template_kind)

		return queryset

	def list(self, request):
		queryset = self.get_queryset()

		paginator = DesignPagination()
		page = paginator.paginate_queryset(queryset, request)
		items = page if page is not None else list(queryset)

		# Ready-made templates need design_payload (editable_fields);
		# others use the lightweight serializer to save bandwidth.
		ready_made = [t for t in items if t.template_kind == 'kst-ready-made']
		others = [t for t in items if t.template_kind != 'kst-ready-made']

		data = (
			DesignTemplateSerializer(ready_made, many=True).data
			+ DesignTemplateListSerializer(others, many=True).data
		)

		if page is not None:
			return paginator.get_paginated_response(data)
		return Response(data)

	def retrieve(self, request, pk=None):
		template = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = DesignTemplateSerializer(template)
		return Response(serializer.data)

	def create(self, request):
		serializer = DesignTemplateCreateUpdateSerializer(data=request.data)
		if serializer.is_valid():
			template = DesignTemplate.objects.create(
				created_by=request.user,
				**serializer.validated_data,
			)
			return Response(
				DesignTemplateSerializer(template).data,
				status=status.HTTP_201_CREATED,
			)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def update(self, request, pk=None):
		template = get_object_or_404(DesignTemplate.objects.all(), pk=pk)
		serializer = DesignTemplateCreateUpdateSerializer(
			template,
			data=request.data,
			partial=False,
		)
		if serializer.is_valid():
			serializer.save()
			return Response(DesignTemplateSerializer(template).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def partial_update(self, request, pk=None):
		template = get_object_or_404(DesignTemplate.objects.all(), pk=pk)
		serializer = DesignTemplateCreateUpdateSerializer(
			template,
			data=request.data,
			partial=True,
		)
		if serializer.is_valid():
			serializer.save()
			return Response(DesignTemplateSerializer(template).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def destroy(self, request, pk=None):
		template = get_object_or_404(DesignTemplate.objects.all(), pk=pk)
		template.delete()
		return Response(status=status.HTTP_204_NO_CONTENT)


class DesignElementViewSet(viewsets.ViewSet):
	"""ViewSet for public element browsing and admin element management."""

	pagination_class = DesignPagination

	def get_permissions(self):
		if self.action in ['list', 'retrieve']:
			return [AllowAny()]
		return [IsAuthenticated(), IsAdminUser()]

	def get_queryset(self):
		queryset = DesignElement.objects.all().order_by('-updated_at')

		include_inactive = self.request.query_params.get('include_inactive') == '1'
		if not include_inactive or not self.request.user.is_authenticated or not self.request.user.is_staff:
			queryset = queryset.filter(is_active=True)

		return queryset

	def _seed_defaults_if_empty(self):
		if DesignElement.objects.exists():
			return
		from .default_elements import DEFAULT_ELEMENTS
		existing_icons = set(
			DesignElement.objects.values_list('icon_ref', flat=True)
		)
		to_create = [
			DesignElement(**data)
			for data in DEFAULT_ELEMENTS
			if data['icon_ref'] not in existing_icons
		]
		if to_create:
			DesignElement.objects.bulk_create(to_create)

	@action(detail=False, methods=['get'])
	def providers(self, request):
		from .icon_providers import list_providers
		return Response(list_providers())

	@action(detail=False, methods=['get'])
	def search(self, request):
		from .icon_providers import search_provider, ProviderError

		provider = request.query_params.get('provider', '').strip()
		query = request.query_params.get('q', '').strip()
		if not provider or not query:
			return Response(
				{'error': 'provider and q query params are required.'},
				status=status.HTTP_400_BAD_REQUEST,
			)
		try:
			results = search_provider(provider, query)
		except ProviderError as exc:
			return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
		return Response({'results': results})

	def list(self, request):
		self._seed_defaults_if_empty()
		queryset = self.get_queryset()

		paginator = DesignPagination()
		page = paginator.paginate_queryset(queryset, request)
		if page is not None:
			serializer = DesignElementSerializer(page, many=True)
			return paginator.get_paginated_response(serializer.data)

		serializer = DesignElementSerializer(queryset, many=True)
		return Response(serializer.data)

	def retrieve(self, request, pk=None):
		element = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = DesignElementSerializer(element)
		return Response(serializer.data)

	def create(self, request):
		serializer = DesignElementCreateUpdateSerializer(data=request.data)
		if serializer.is_valid():
			element = DesignElement.objects.create(
				created_by=request.user,
				**serializer.validated_data,
			)
			return Response(
				DesignElementSerializer(element).data,
				status=status.HTTP_201_CREATED,
			)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def update(self, request, pk=None):
		element = get_object_or_404(DesignElement.objects.all(), pk=pk)
		serializer = DesignElementCreateUpdateSerializer(
			element,
			data=request.data,
			partial=False,
		)
		if serializer.is_valid():
			serializer.save()
			return Response(DesignElementSerializer(element).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def partial_update(self, request, pk=None):
		element = get_object_or_404(DesignElement.objects.all(), pk=pk)
		serializer = DesignElementCreateUpdateSerializer(
			element,
			data=request.data,
			partial=True,
		)
		if serializer.is_valid():
			serializer.save()
			return Response(DesignElementSerializer(element).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def destroy(self, request, pk=None):
		element = get_object_or_404(DesignElement.objects.all(), pk=pk)
		element.delete()
		return Response(status=status.HTTP_204_NO_CONTENT)


class SystemFontViewSet(viewsets.ViewSet):
	"""
	ViewSet for system-wide font management.
	GET list is public (editor needs fonts). Create/update/delete are admin-only.
	"""

	def get_permissions(self):
		if self.action in ['list', 'retrieve', 'font_data']:
			return [AllowAny()]
		return [IsAuthenticated(), IsAdminUser()]

	def get_queryset(self):
		queryset = SystemFont.objects.all().order_by('name')

		include_inactive = self.request.query_params.get('include_inactive') == '1'
		if not include_inactive or not self.request.user.is_authenticated or not self.request.user.is_staff:
			queryset = queryset.filter(is_active=True)

		return queryset

	def list(self, request):
		"""List all system fonts (metadata only, no font_data for performance)."""
		queryset = self.get_queryset()

		include_data = request.query_params.get('include_data') == '1'
		if include_data:
			serializer = SystemFontSerializer(queryset, many=True)
		else:
			serializer = SystemFontListSerializer(queryset, many=True)
		return Response(serializer.data)

	def retrieve(self, request, pk=None):
		"""Retrieve a single font with full data."""
		font = get_object_or_404(self.get_queryset(), pk=pk)
		serializer = SystemFontSerializer(font)
		return Response(serializer.data)

	@action(detail=True, methods=['get'], url_path='font-data')
	def font_data(self, request, pk=None):
		"""Return just the font_data for a single font (for lazy loading)."""
		font = get_object_or_404(SystemFont.objects.filter(is_active=True), pk=pk)
		return Response({'id': font.id, 'name': font.name, 'font_data': font.font_data})

	def create(self, request):
		serializer = SystemFontCreateSerializer(data=request.data)
		if serializer.is_valid():
			font = SystemFont.objects.create(
				uploaded_by=request.user,
				**serializer.validated_data,
			)
			return Response(
				SystemFontSerializer(font).data,
				status=status.HTTP_201_CREATED,
			)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def partial_update(self, request, pk=None):
		font = get_object_or_404(SystemFont.objects.all(), pk=pk)
		serializer = SystemFontCreateSerializer(
			font,
			data=request.data,
			partial=True,
		)
		if serializer.is_valid():
			serializer.save()
			return Response(SystemFontSerializer(font).data)
		return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

	def destroy(self, request, pk=None):
		font = get_object_or_404(SystemFont.objects.all(), pk=pk)
		font.delete()
		return Response(status=status.HTTP_204_NO_CONTENT)
