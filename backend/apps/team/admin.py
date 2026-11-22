from django.contrib import admin

from .models import TeamMember

for model in [TeamMember]:
    admin.site.register(model)
