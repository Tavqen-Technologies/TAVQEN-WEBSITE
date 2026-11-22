from django.contrib import admin

from .models import MediaAsset

for model in [MediaAsset]:
    admin.site.register(model)
