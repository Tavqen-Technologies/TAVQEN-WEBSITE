from django.contrib import admin

from .models import ProductCategory, Product, ProductScreenshot, ProductUpdate

for model in [ProductCategory, Product, ProductScreenshot, ProductUpdate]:
    admin.site.register(model)
