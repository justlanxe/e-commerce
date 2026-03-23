from django.db import models
from django.contrib.auth.models import User
from django.utils.text import slugify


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
		choices=[
			('chopping-board', 'Chopping Board'),
			('knife-handle', 'Knife Handle'),
			('mug-lid', 'Mug Lid'),
		],
		help_text="Type of product this design is for"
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
