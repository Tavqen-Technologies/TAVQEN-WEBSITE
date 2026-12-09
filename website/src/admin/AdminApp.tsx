import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { Seo } from '../components/layout/Seo'
import { Spinner } from '../components/ui/States'
import { AdminLayout } from './AdminLayout'
import { AuthProvider, useAuth } from './auth'
import { AccountPage, AuditLogPage, DashboardPage, SettingsPage } from './pages/AdminPages'
import { EmailLogPage } from './pages/EmailLogPage'
import { UsersPage } from './pages/StaffPage'
import { LoginPage, ResetPasswordPage } from './pages/AuthPages'
import MediaLibraryPage from './pages/MediaLibraryPage'
import InterfaceTextPage from './pages/InterfaceTextPage'
import WebsiteImagesPage from './pages/WebsiteImagesPage'
import { PageEditPage, PagesListPage } from './pages/PagesEditor'
import { ResourceEditPage } from './pages/ResourceEditPage'
import { ResourceListPage } from './pages/ResourceListPage'
import { ApplicationDetail, ApplicationList, InquiryDetail, InquiryList } from './pages/SubmissionsPages'
import { RESOURCES } from './resources'
import { ClientsOverviewPage, OrganizationDetailPage, OrganizationsListPage } from './clients/OrganizationPages'
import { ClientActivityPage, ClientUsersPage, InvitationsPage } from './clients/PeoplePages'
import { ClientProjectDetailPage, ClientProjectsListPage } from './clients/ProjectPages'
import { ClientInvoiceDetailPage, ClientInvoicesListPage, ClientSupportListPage, ClientTicketDetailPage } from './clients/SupportBillingPages'
import { ClientApprovalsPage, ClientDocumentsPage } from './clients/WorkPages'
import { CrmOverviewPage } from './crm/OverviewPage'
import { FollowUpsPage } from './crm/FollowUpsPage'
import { LeadDetailPage } from './crm/LeadDetailPage'
import { LeadsListPage } from './crm/LeadsPage'
import { ProposalPage } from './proposals/ProposalPage'
import { ProposalsListPage } from './proposals/ProposalsPage'
import { ProposalSettingsPage } from './proposals/SettingsPage'
import { TemplatesPage } from './proposals/TemplatesPage'
import { SeoAuditPage } from './seo/SeoAuditPage'
import { SeoBulkPage } from './seo/SeoBulkPage'
import { SeoImagesPage } from './seo/SeoImagesPage'
import { SeoLinksPage } from './seo/SeoLinksPage'
import { SeoOverviewPage } from './seo/SeoOverviewPage'
import { SeoPageEditor } from './seo/SeoPageEditor'
import { SeoPagesPage } from './seo/SeoPagesPage'
import { SeoPerformancePage } from './seo/SeoPerformancePage'
import { SeoRedirectsPage } from './seo/SeoRedirectsPage'
import { SeoReportsPage } from './seo/SeoReportsPage'
import { SeoSettingsPage } from './seo/SeoSettingsPage'
import { SeoSitemapPage } from './seo/SeoSitemapPage'
import { SeoStructuredDataPage } from './seo/SeoStructuredDataPage'
import { SeoTasksPage } from './seo/SeoTasksPage'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Checking session" />
      </div>
    )
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

// Per-screen access is checked in AdminLayout from admin/access.ts (same map as the sidebar).

export default function AdminApp() {
  return (
    <AuthProvider>
      <Seo title="CMS" noindex />
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route
          element={
            <RequireAuth>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="pages" element={<PagesListPage />} />
          <Route path="pages/:id" element={<PageEditPage />} />
          <Route path="media" element={<MediaLibraryPage />} />
          <Route path="interface-text" element={<InterfaceTextPage />} />
          <Route path="images" element={<WebsiteImagesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="inquiries" element={<InquiryList />} />
          <Route path="inquiries/:id" element={<InquiryDetail />} />
          <Route path="applications" element={<ApplicationList />} />
          <Route path="applications/:id" element={<ApplicationDetail />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="audit-log" element={<AuditLogPage />} />
          <Route path="email-log" element={<EmailLogPage />} />
          <Route path="seo" element={<SeoOverviewPage />} />
          <Route path="seo/pages" element={<SeoPagesPage />} />
          <Route path="seo/pages/edit" element={<SeoPageEditor />} />
          <Route path="seo/bulk" element={<SeoBulkPage />} />
          <Route path="seo/audit" element={<SeoAuditPage />} />
          <Route path="seo/tasks" element={<SeoTasksPage />} />
          <Route path="seo/links" element={<SeoLinksPage />} />
          <Route path="seo/reports" element={<SeoReportsPage />} />
          <Route path="seo/redirects" element={<SeoRedirectsPage />} />
          <Route path="seo/sitemap" element={<SeoSitemapPage />} />
          <Route path="seo/structured-data" element={<SeoStructuredDataPage />} />
          <Route path="seo/images" element={<SeoImagesPage />} />
          <Route path="seo/performance" element={<SeoPerformancePage />} />
          <Route path="seo/settings" element={<SeoSettingsPage />} />
          {/* Sales: lead management (CRM) and proposals. */}
          <Route path="crm" element={<CrmOverviewPage />} />
          <Route path="crm/leads" element={<LeadsListPage />} />
          <Route path="crm/leads/:id" element={<LeadDetailPage />} />
          <Route path="crm/follow-ups" element={<FollowUpsPage />} />
          <Route path="crm/proposals" element={<ProposalsListPage />} />
          <Route path="crm/proposals/:id" element={<ProposalPage />} />
          <Route path="crm/templates" element={<TemplatesPage />} />
          <Route path="crm/settings" element={<ProposalSettingsPage />} />
          <Route path="clients" element={<ClientsOverviewPage />} />
          <Route path="clients/organizations" element={<OrganizationsListPage />} />
          <Route path="clients/organizations/:id" element={<OrganizationDetailPage />} />
          <Route path="clients/invitations" element={<InvitationsPage />} />
          <Route path="clients/users" element={<ClientUsersPage />} />
          <Route path="clients/projects" element={<ClientProjectsListPage />} />
          <Route path="clients/projects/:id" element={<ClientProjectDetailPage />} />
          <Route path="clients/support" element={<ClientSupportListPage />} />
          <Route path="clients/support/:id" element={<ClientTicketDetailPage />} />
          <Route path="clients/documents" element={<ClientDocumentsPage />} />
          <Route path="clients/approvals" element={<ClientApprovalsPage />} />
          <Route path="clients/invoices" element={<ClientInvoicesListPage />} />
          <Route path="clients/invoices/:id" element={<ClientInvoiceDetailPage />} />
          <Route path="clients/activity" element={<ClientActivityPage />} />
          {Object.values(RESOURCES).map((def) => [
            <Route key={def.key} path={def.key} element={<ResourceListPage key={def.key} def={def} />} />,
            <Route key={`${def.key}-edit`} path={`${def.key}/:id`} element={<ResourceEditPage key={def.key} def={def} />} />,
          ])}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
