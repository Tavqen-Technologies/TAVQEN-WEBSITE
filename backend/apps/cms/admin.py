from django.contrib import admin

from .models import SiteSettings, NavigationItem, PageContent, PageSection, FAQ, LegalPage, SEOSettings

for model in [SiteSettings, NavigationItem, PageContent, PageSection, FAQ, LegalPage, SEOSettings]:
    admin.site.register(model)
