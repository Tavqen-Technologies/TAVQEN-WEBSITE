from django.contrib import admin

from .models import FAQ, ImageSlot, InterfaceText, LegalPage, NavigationItem, PageContent, PageSection, SEOSettings, SiteSettings

for model in [SiteSettings, NavigationItem, PageContent, PageSection, FAQ, LegalPage, SEOSettings, InterfaceText, ImageSlot]:
    admin.site.register(model)
