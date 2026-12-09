import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { PublicLayout } from './components/layout/PublicLayout'
import { ToastProvider } from './components/ui/Toast'
import { BrandLoader } from './components/ui/States'
import HomePage from './pages/public/HomePage'

// The public site and the CMS share one pure light theme (see index.css).

// Route-level code splitting: every page except Home is its own chunk.
const WhatWeBuildPage = lazy(() => import('./pages/public/WhatWeBuildPage'))
const ServiceDetailPage = lazy(() => import('./pages/public/ServiceDetailPage'))
const ProductsPage = lazy(() => import('./pages/public/ProductsPage'))
const ProductDetailPage = lazy(() => import('./pages/public/ProductDetailPage'))
const ProjectsPage = lazy(() => import('./pages/public/ProjectsPage'))
const ProjectDetailPage = lazy(() => import('./pages/public/ProjectDetailPage'))
const AboutPage = lazy(() => import('./pages/public/AboutPage'))
const CareersPage = lazy(() => import('./pages/public/CareersPage'))
const JobDetailPage = lazy(() => import('./pages/public/JobDetailPage'))
const ContactPage = lazy(() => import('./pages/public/ContactPage'))
const LegalPage = lazy(() => import('./pages/public/LegalPage'))
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'))
const AdminApp = lazy(() => import('./admin/AdminApp'))
const ClientApp = lazy(() => import('./client/ClientApp'))
// Private, token-based proposal page: no site chrome, noindex (see ProposalViewPage).
const ProposalViewPage = lazy(() => import('./pages/public/ProposalViewPage'))

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 30_000 },
    },
  })
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-mist">
                <BrandLoader label="Loading dashboard" />
              </div>
            }
          >
            <AdminApp />
          </Suspense>
        }
      />
      {/* Client Portal: separate layout, auth context and chunk. */}
      <Route
        path="/client/*"
        element={
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-mist">
                <BrandLoader label="Loading client portal" />
              </div>
            }
          >
            <ClientApp />
          </Suspense>
        }
      />
      <Route
        path="/proposal/:token"
        element={
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-mist"><BrandLoader label="Loading proposal" /></div>}>
            <ProposalViewPage />
          </Suspense>
        }
      />
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="what-we-build" element={<WhatWeBuildPage />} />
        <Route path="what-we-build/:slug" element={<ServiceDetailPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:slug" element={<ProductDetailPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:slug" element={<ProjectDetailPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="careers" element={<CareersPage />} />
        <Route path="careers/:slug" element={<JobDetailPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="legal/:slug" element={<LegalPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

const queryClient = createQueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
