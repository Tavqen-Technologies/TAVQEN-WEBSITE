from django.contrib import admin

from .models import ProjectCategory, Project, ProjectImage, CaseStudy

for model in [ProjectCategory, Project, ProjectImage, CaseStudy]:
    admin.site.register(model)
