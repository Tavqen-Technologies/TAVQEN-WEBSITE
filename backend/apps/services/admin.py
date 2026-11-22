from django.contrib import admin

from .models import Service

for model in [Service]:
    admin.site.register(model)
