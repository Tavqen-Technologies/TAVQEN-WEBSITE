from django.contrib import admin

from .models import JobOpening, JobApplication

for model in [JobOpening, JobApplication]:
    admin.site.register(model)
