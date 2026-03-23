from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from django.shortcuts import get_object_or_404
from .models import SavedDesign
from .serializers import (
	SavedDesignSerializer,
	SavedDesignListSerializer,
	SavedDesignCreateUpdateSerializer,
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
