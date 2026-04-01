from django.utils import timezone
from rest_framework import serializers

from .models import Product, Warehouse, WarehouseInventory


class WarehouseSerializer(serializers.ModelSerializer):
    location = serializers.SerializerMethodField()
    total_products = serializers.IntegerField(read_only=True)
    total_value = serializers.SerializerMethodField()
    utilization_rate = serializers.SerializerMethodField()

    class Meta:
        model = Warehouse
        fields = [
            'id',
            'name',
            'warehouse_type',
            'location',
            'manager',
            'phone',
            'email',
            'capacity',
            'status',
            'total_products',
            'total_value',
            'utilization_rate',
            'created_at',
            'updated_at',
        ]

    def get_location(self, obj):
        return {
            'address': obj.address,
            'city': obj.city,
            'state': obj.state,
            'zipCode': obj.zip_code,
            'country': obj.country,
        }

    def get_total_value(self, obj):
        return float(obj.total_value)

    def get_utilization_rate(self, obj):
        return round(float(obj.utilization_rate), 2)


class WarehouseCreateUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Warehouse
        fields = [
            'name',
            'warehouse_type',
            'address',
            'city',
            'state',
            'zip_code',
            'country',
            'manager',
            'phone',
            'email',
            'capacity',
            'status',
        ]


class WarehouseInventorySerializer(serializers.ModelSerializer):
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    available_quantity = serializers.IntegerField(read_only=True)
    total_value = serializers.SerializerMethodField()

    class Meta:
        model = WarehouseInventory
        fields = [
            'id',
            'product',
            'external_product_id',
            'product_name',
            'sku',
            'warehouse',
            'warehouse_name',
            'quantity',
            'reserved_quantity',
            'available_quantity',
            'reorder_point',
            'max_stock',
            'unit_cost',
            'total_value',
            'last_restocked',
            'supplier',
            'category',
            'status',
            'created_at',
            'updated_at',
        ]

    def get_total_value(self, obj):
        return float(obj.total_value)


class WarehouseInventoryCreateUpdateSerializer(serializers.ModelSerializer):
    product = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = WarehouseInventory
        fields = [
            'product',
            'external_product_id',
            'product_name',
            'sku',
            'warehouse',
            'quantity',
            'reserved_quantity',
            'reorder_point',
            'max_stock',
            'unit_cost',
            'last_restocked',
            'supplier',
            'category',
            'status',
        ]

    def validate(self, attrs):
        quantity = attrs.get('quantity', getattr(self.instance, 'quantity', 0))
        reserved_quantity = attrs.get(
            'reserved_quantity',
            getattr(self.instance, 'reserved_quantity', 0),
        )
        reorder_point = attrs.get(
            'reorder_point',
            getattr(self.instance, 'reorder_point', 0),
        )
        max_stock = attrs.get('max_stock', getattr(self.instance, 'max_stock', 0))

        if reserved_quantity > quantity:
            raise serializers.ValidationError(
                {'reserved_quantity': 'Reserved quantity cannot exceed total quantity.'}
            )

        if reorder_point > max_stock:
            raise serializers.ValidationError(
                {'reorder_point': 'Reorder point cannot exceed max stock.'}
            )

        return attrs

    def create(self, validated_data):
        if 'last_restocked' not in validated_data:
            validated_data['last_restocked'] = timezone.now()
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if 'quantity' in validated_data and validated_data['quantity'] != instance.quantity:
            validated_data.setdefault('last_restocked', timezone.now())
        return super().update(instance, validated_data)
