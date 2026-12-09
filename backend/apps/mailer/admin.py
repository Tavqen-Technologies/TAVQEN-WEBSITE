from django.contrib import admin

from .models import EmailEvent, EmailSuppression, OutboundEmail


class _ReadOnly(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(OutboundEmail)
class OutboundEmailAdmin(_ReadOnly):
    list_display = ["created_at", "kind", "to_email", "subject", "status", "provider"]
    list_filter = ["status", "kind", "provider"]
    search_fields = ["to_email", "subject", "provider_message_id", "correlation_id"]
    date_hierarchy = "created_at"


@admin.register(EmailEvent)
class EmailEventAdmin(_ReadOnly):
    list_display = ["created_at", "event_type", "recipient", "provider_message_id"]
    list_filter = ["event_type"]
    search_fields = ["recipient", "provider_message_id"]


@admin.register(EmailSuppression)
class EmailSuppressionAdmin(admin.ModelAdmin):
    list_display = ["email", "reason", "created_at"]
    list_filter = ["reason"]
    search_fields = ["email"]
