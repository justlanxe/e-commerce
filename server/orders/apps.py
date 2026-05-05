from django.apps import AppConfig


class OrdersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'orders'
    verbose_name = 'Orders & Cart'
    
    def ready(self):
        """Import signals when app is ready"""
        import orders.signals  # noqa

        # Connect cross-app notification signals
        from django.db.models.signals import post_save
        from reviews.models import Review
        from products.models import ProductVariant

        post_save.connect(orders.signals._on_review_created, sender=Review)
        post_save.connect(orders.signals._on_variant_saved, sender=ProductVariant)
