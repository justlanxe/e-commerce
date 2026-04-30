from django.utils import timezone
from rest_framework import serializers

from .models import Product, Warehouse, WarehouseInventory, WarehouseInventoryMovement


def ensure_user_can_write_warehouse(user, warehouse):
    """
    Enforce role-based warehouse scoping on writes.

    Rules:
      - Anonymous/missing user: allow (upstream permission classes gate this).
      - Super-admin (is_superuser): always allowed.
      - User with no `profile` or empty `assigned_warehouses`: allowed
        (backward-compatible: admins without explicit scoping can write anywhere).
      - Otherwise: the target warehouse must be in the user's assigned set.

    Raises `serializers.ValidationError` if the user is out of scope.
    """
    if user is None or not getattr(user, 'is_authenticated', False):
        return
    if getattr(user, 'is_superuser', False):
        return
    profile = getattr(user, 'profile', None)
    if profile is None:
        return
    try:
        assigned_ids = set(profile.assigned_warehouses.values_list('pk', flat=True))
    except Exception:
        return
    if not assigned_ids:
        return
    warehouse_pk = getattr(warehouse, 'pk', None) or warehouse
    try:
        warehouse_pk = int(warehouse_pk)
    except (TypeError, ValueError):
        return
    if warehouse_pk not in assigned_ids:
        raise serializers.ValidationError(
            {
                'warehouse': (
                    'You are not assigned to this warehouse. '
                    'Contact a super-admin to adjust your warehouse assignments.'
                )
            }
        )


class WarehouseSerializer(serializers.ModelSerializer):
    location = serializers.SerializerMethodField()
    flow_stage = serializers.SerializerMethodField()
    flow_role = serializers.SerializerMethodField()
    total_products = serializers.IntegerField(read_only=True)
    total_value = serializers.SerializerMethodField()
    utilization_rate = serializers.SerializerMethodField()

    class Meta:
        model = Warehouse
        fields = [
            'id',
            'name',
            'warehouse_type',
            'warehouse_role',
            'description',
            'flow_stage',
            'flow_role',
            'location',
            'manager',
            'phone',
            'email',
            'capacity',
            'flow_position',
            'status',
            'total_products',
            'total_value',
            'utilization_rate',
            'created_at',
            'updated_at',
        ]

    @staticmethod
    def _default_flow_stage(warehouse_type):
        if warehouse_type == 'mighty-mart':
            return 'Intake Stage'
        if warehouse_type == 'kst':
            return 'Fulfillment Stage'
        return 'Transfer Stage'

    def get_flow_role(self, obj):
        flow_roles_map = self.context.get('flow_roles_map') or {}
        role = flow_roles_map.get(obj.id)
        if role in {'source', 'node', 'destination'}:
            return role
        return 'node'

    def get_flow_stage(self, obj):
        flow_stage = (obj.flow_stage or '').strip()
        if flow_stage:
            return flow_stage
        return self._default_flow_stage(obj.warehouse_type)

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
            'warehouse_role',
            'description',
            'flow_stage',
            'address',
            'city',
            'state',
            'zip_code',
            'country',
            'manager',
            'phone',
            'email',
            'capacity',
            'flow_position',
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

        # Role-based warehouse scoping
        warehouse = attrs.get('warehouse', getattr(self.instance, 'warehouse', None))
        request = self.context.get('request') if hasattr(self, 'context') else None
        if warehouse is not None and request is not None:
            ensure_user_can_write_warehouse(getattr(request, 'user', None), warehouse)

        return attrs

    def create(self, validated_data):
        if 'last_restocked' not in validated_data:
            validated_data['last_restocked'] = timezone.now()
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if 'quantity' in validated_data and validated_data['quantity'] != instance.quantity:
            validated_data.setdefault('last_restocked', timezone.now())
        return super().update(instance, validated_data)


class WarehouseInventoryMovementSerializer(serializers.ModelSerializer):
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    total_cost_delta = serializers.SerializerMethodField()
    performed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = WarehouseInventoryMovement
        fields = [
            'id',
            'inventory_item',
            'warehouse',
            'warehouse_name',
            'product',
            'sku',
            'product_name',
            'movement_type',
            'quantity_delta',
            'quantity_after',
            'unit_cost_applied',
            'total_cost_delta',
            'reference_type',
            'reference_id',
            'notes',
            'performed_by',
            'performed_by_name',
            'created_at',
        ]

    def get_total_cost_delta(self, obj):
        return float(obj.total_cost_delta)

    def get_performed_by_name(self, obj):
        if not obj.performed_by:
            return 'System'
        return obj.performed_by.get_full_name().strip() or obj.performed_by.username
