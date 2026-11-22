from django.contrib import admin

from .models import ProjectInquiry

for model in [ProjectInquiry]:
    admin.site.register(model)
