from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.db.models import Avg
from .models import Review


@receiver(post_save, sender=Review)
def update_product_rating_on_save(sender, instance, **kwargs):
    """Recalculate product rating and review count when a review is saved"""
    _update_product_rating(instance.product)


@receiver(post_delete, sender=Review)
def update_product_rating_on_delete(sender, instance, **kwargs):
    """Recalculate product rating and review count when a review is deleted"""
    _update_product_rating(instance.product)


def _update_product_rating(product):
    """Recalculate and update product rating and review count from approved reviews"""
    approved_reviews = product.reviews.filter(is_approved=True)
    review_count = approved_reviews.count()
    avg_rating = approved_reviews.aggregate(avg=Avg('rating'))['avg'] or 0
    
    # Update without triggering Product.save() signals
    from products.models import Product
    Product.objects.filter(pk=product.pk).update(
        rating=round(avg_rating, 2),
        review_count=review_count
    )
