import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { Seo } from '../components/layout/Seo'
import { BrandLoader } from '../components/ui/States'
import { ClientAuthProvider, useClientAuth } from './auth'
import { ClientLayout } from './ClientLayout'
import { AcceptInvitationPage, ClientLoginPage, ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthPages'
import { DashboardPage } from './pages/DashboardPage'
import { AccountPage, MembersPage, OrganizationPage } from './pages/OrganizationPages'
import { ProjectDetailPage, ProjectsPage } from './pages/ProjectsPages'
import { SupportDetailPage, SupportListPage } from './pages/SupportPages'
import { ActivityPage, ApprovalsPage, DocumentsPage, InvoiceDetailPage, InvoicesPage, NotificationsPage } from './pages/WorkPages'

/** UI gate only; the backend authorizes every request independently. */
function RequireClient({ children }: { children: ReactNode }) {
  const { session, loading } = useClientAuth()
  const location = useLocation()
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center bg-mist">
        <BrandLoader label="Opening your workspace" />
      </div>
    )
  if (!session) return <Navigate to="/client/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

export default function ClientApp() {
  return (
    <ClientAuthProvider>
      <Seo title="Client Portal" noindex />
      <Routes>
        <Route path="login" element={<ClientLoginPage />} />
        <Route path="accept-invitation/:token" element={<AcceptInvitationPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route
          element={
            <RequireClient>
              <ClientLayout />
            </RequireClient>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="support" element={<SupportListPage />} />
          <Route path="support/:ticketId" element={<SupportDetailPage />} />
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="invoices/:invoiceId" element={<InvoiceDetailPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="organization" element={<OrganizationPage />} />
          <Route path="organization/members" element={<MembersPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </ClientAuthProvider>
  )
}
