import re

file_path = "/Users/shajieannef.cordevilla/kst/e-commerce/server/orders/models.py"
with open(file_path, "r") as f:
    content = f.read()

old_queue = """    preorder_queue_position = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="FCFS queue position for preorder allocation (1 = next in line)"
    )"""

new_queue = """    preorder_queue_position = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="FCFS queue position for preorder allocation (1 = next in line)"
    )
    fulfilled_quantity = models.PositiveIntegerField(
        default=0,
        help_text="Quantity of this item that has already been fulfilled from restocks"
    )"""

content = content.replace(old_queue, new_queue)

with open(file_path, "w") as f:
    f.write(content)
