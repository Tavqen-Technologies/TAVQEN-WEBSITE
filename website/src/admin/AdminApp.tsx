import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { Seo } from '../components/layout/Seo'
import { LinkButton } from '../components/ui/Button'
import { Spinner } from '../components/ui/States'
import { AdminLayout } from './AdminLayout'
import { AuthProvider, useAuth } from './auth'
import { AccountPage, AuditLogPage, DashboardPage, SettingsPage, UsersPage } from './pages/AdminPages'
import { LoginPage, ResetPasswordPage } from './pages/AuthPages'
import MediaLibraryPage from './pages/MediaLibraryPage'
import { PageEditPage, PagesListPage } from './pages/PagesEditor'
import { ResourceEditPage } from './pages/ResourceEditPage'
import { ResourceListPage } from './pages/ResourceListPage'
import { ApplicationDetail, ApplicationList, InquiryDetail, InquiryList } from './pages/SubmissionsPages'
import { RESOURCES } from './resources'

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

function RequirePermission({ need, children }: { need: 'submissions' | 'settings' | 'users'; children: ReactNode }) {
  const { user } = useAuth()
  if (!user?.permissions[need])
    return (
      <div className="py-20 text-center">
        <h1 className="font-display text-xl font-semibold">You don’t have access to this area.</h1>
        <p className="mt-2 text-sm text-ink-2">Ask a super administrator if you need it.</p>
        <LinkButton to="/admin" variant="secondary" size="sm" className="mt-6">
          Back to dashboard
        </LinkButton>
      </div>
    )
  return <>{children}</>
}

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
          <Route path="settings" element={<SettingsPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="inquiries" element={<RequirePermission need="submissions"><InquiryList /></RequirePermission>} />
          <Route path="inquiries/:id" element={<RequirePermission need="submissions"><InquiryDetail /></RequirePermission>} />
          <Route path="applications" element={<RequirePermission need="submissions"><ApplicationList /></RequirePermission>} />
          <Route path="applications/:id" element={<RequirePermission need="submissions"><ApplicationDetail /></RequirePermission>} />
          <Route path="users" element={<RequirePermission need="users"><UsersPage /></RequirePermission>} />
          <Route path="audit-log" element={<RequirePermission need="submissions"><AuditLogPage /></RequirePermission>} />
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
