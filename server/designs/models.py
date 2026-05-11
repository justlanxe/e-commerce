from django.db import models
from django.contrib.auth.models import User
from django.utils.text import slugify


PRODUCT_TYPE_CHOICES = [
	('chopping-board', 'Chopping Board'),
	('knife-handle', 'Knife Handle'),
	('mug-lid', 'Mug Lid'),
]

TEMPLATE_KIND_CHOICES = [
	('kst-design', 'KST Design'),
	('kst-pre-design', 'KST Pre-Design'),
	('kst-ready-made', 'KST Ready-Made'),
]

ELEMENT_CATEGORY_CHOICES = [
	('graphics', 'Graphics'),
]


class SavedDesign(models.Model):
	"""Model for user-created and saved designs"""
    
	user = models.ForeignKey(
		User,
		on_delete=models.CASCADE,
		related_name='saved_designs',
		help_text="The user who created this design"
	)
    
	name = models.CharField(
		max_length=255,
		help_text="User-provided name for the design"
	)
    
	slug = models.SlugField(
		max_length=255,
		blank=True,
		help_text="Auto-generated slug from name"
	)
    
	description = models.TextField(
		blank=True,
		default='',
		help_text="Optional description of the design"
	)
    
	# Design content
	product_type = models.CharField(
		max_length=50,
		choices=PRODUCT_TYPE_CHOICES,
		help_text="Type of product this design is for"
	)

	product = models.ForeignKey(
		'products.Product',
		on_delete=models.SET_NULL,
		null=True,
		blank=True,
		related_name='saved_designs',
		help_text='Specific product this design was created for'
	)
    
	design_payload = models.JSONField(
		default=dict,
		blank=True,
		help_text="Complete design configuration (SVG data, text layers, positioning, etc.)"
	)
    
	preview_url = models.TextField(
		blank=True,
		default='',
		help_text="Base64 or URL of design preview image"
	)
    
	thumbnail_url = models.TextField(
		blank=True,
		default='',
		help_text="URL of thumbnail image for dashboard display"
	)
    
	# Metadata
	is_public = models.BooleanField(
		default=False,
		help_text="Whether this design is public/shared"
	)
    
	is_draft = models.BooleanField(
		default=True,
		help_text="Whether this is a draft or finalized design"
	)
    
	# Timestamps
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)
    
	class Meta:
		ordering = ['-updated_at']
		indexes = [
			models.Index(fields=['user', '-updated_at']),
			models.Index(fields=['slug']),
			models.Index(fields=['is_public']),
		]
		verbose_name_plural = "Saved Designs"
    
	def __str__(self):
		return f"{self.name} by {self.user.username}"
    
	def save(self, *args, **kwargs):
		"""Auto-generate slug from name if not provided"""
		if not self.slug:
			self.slug = slugify(self.name)
			# Ensure unique slug per user
			original_slug = self.slug
			counter = 1
			while SavedDesign.objects.filter(
				slug=self.slug,
				user=self.user
			).exclude(pk=self.pk).exists():
				self.slug = f'{original_slug}-{counter}'
				counter += 1
		super().save(*args, **kwargs)


class DesignTemplate(models.Model):
	"""Admin-managed template library for the Design Your Own editor."""

	name = models.CharField(
		max_length=255,
		help_text='Template display name'
	)

	slug = models.SlugField(
		max_length=255,
		blank=True,
		help_text='Auto-generated slug from template name'
	)

	description = models.TextField(
		blank=True,
		default='',
		help_text='Optional template description'
	)

	product_type = models.CharField(
		max_length=50,
		choices=PRODUCT_TYPE_CHOICES,
		help_text='Product type this template is built for'
	)

	template_kind = models.CharField(
		max_length=32,
		choices=TEMPLATE_KIND_CHOICES,
		default='kst-pre-design',
		help_text='Template source type used for customer filtering'
	)

	is_editable = models.BooleanField(
		default=False,
		help_text='Whether customers can load and edit this template in the canvas editor'
	)

	design_payload = models.JSONField(
		default=dict,
		blank=True,
		help_text='Serialized editor payload with tabs/layers'
	)

	preview_url = models.TextField(
		blank=True,
		default='',
		help_text='Preview image URL/DataURL shown in template cards'
	)

	thumbnail_url = models.TextField(
		blank=True,
		default='',
		help_text='Optional compact thumbnail URL/DataURL'
	)

	is_active = models.BooleanField(
		default=True,
		help_text='Inactive templates are hidden from the public editor'
	)

	created_by = models.ForeignKey(
		User,
		on_delete=models.SET_NULL,
		related_name='created_design_templates',
		null=True,
		blank=True,
		help_text='Admin who created this template'
	)

	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		ordering = ['-updated_at']
		indexes = [
			models.Index(fields=['is_active']),
			models.Index(fields=['product_type', 'is_active']),
			models.Index(fields=['slug']),
		]
		verbose_name = 'Design Template'
		verbose_name_plural = 'Design Templates'

	def __str__(self):
		return f"{self.name} ({self.get_template_kind_display()})"

	def save(self, *args, **kwargs):
		if not self.slug:
			base_slug = slugify(self.name)[:220] or 'template'
			self.slug = base_slug
			counter = 1
			while DesignTemplate.objects.filter(slug=self.slug).exclude(pk=self.pk).exists():
				suffix = f'-{counter}'
				self.slug = f"{base_slug[: max(1, 255 - len(suffix))]}{suffix}"
				counter += 1

		self.is_editable = self.template_kind in ('kst-design', 'kst-ready-made')
		super().save(*args, **kwargs)


class SystemFont(models.Model):
	"""Admin-managed font library for the Design Your Own editor."""

	name = models.CharField(
		max_length=255,
		unique=True,
		help_text='Font display name (e.g. Allura, Trajan)'
	)

	font_data = models.TextField(
		help_text='Base64-encoded font file data (data:font/... URL)'
	)

	category = models.CharField(
		max_length=32,
		choices=[
			('script', 'Script / Cursive'),
			('serif', 'Serif / Classic'),
			('sans', 'Sans-Serif / Modern'),
			('handwritten', 'Handwritten'),
			('display', 'Display / Decorative'),
		],
		default='script',
		help_text='Font style category for filtering'
	)

	is_active = models.BooleanField(
		default=True,
		help_text='Inactive fonts are hidden from the editor'
	)

	uploaded_by = models.ForeignKey(
		User,
		on_delete=models.SET_NULL,
		related_name='uploaded_system_fonts',
		null=True,
		blank=True,
		help_text='Admin who uploaded this font'
	)

	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		ordering = ['name']
		indexes = [
			models.Index(fields=['is_active']),
			models.Index(fields=['category', 'is_active']),
		]
		verbose_name = 'System Font'
		verbose_name_plural = 'System Fonts'

	def __str__(self):
		return f"{self.name} ({self.get_category_display()})"


class DesignElement(models.Model):
	"""Admin-managed element library for the Design Your Own editor."""

	name = models.CharField(
		max_length=255,
		help_text='Element display name'
	)

	slug = models.SlugField(
		max_length=255,
		blank=True,
		help_text='Auto-generated slug from element name'
	)

	category = models.CharField(
		max_length=32,
		choices=ELEMENT_CATEGORY_CHOICES,
		default='graphics',
		help_text='Editor element grouping'
	)

	iconify_icon = models.CharField(
		max_length=120,
		help_text='Iconify icon name (e.g., mdi:heart)'
	)

	is_active = models.BooleanField(
		default=True,
		help_text='Inactive elements are hidden from the editor'
	)

	created_by = models.ForeignKey(
		User,
		on_delete=models.SET_NULL,
		related_name='created_design_elements',
		null=True,
		blank=True,
		help_text='Admin who created this element'
	)

	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		ordering = ['-updated_at']
		indexes = [
			models.Index(fields=['is_active']),
			models.Index(fields=['category', 'is_active']),
			models.Index(fields=['slug']),
		]
		verbose_name = 'Design Element'
		verbose_name_plural = 'Design Elements'

	def __str__(self):
		return f"{self.name} ({self.get_category_display()})"

	def save(self, *args, **kwargs):
		if not self.slug:
			base_slug = slugify(self.name)[:220] or 'element'
			self.slug = base_slug
			counter = 1
			while DesignElement.objects.filter(slug=self.slug).exclude(pk=self.pk).exists():
				suffix = f'-{counter}'
				self.slug = f"{base_slug[: max(1, 255 - len(suffix))]}{suffix}"
				counter += 1
		super().save(*args, **kwargs)
