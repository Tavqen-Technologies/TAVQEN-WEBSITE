import { useQuery } from '@tanstack/react-query'

import { api } from './api'
import type {
  Category,
  FAQ,
  JobDetail,
  JobSummary,
  LegalPage,
  Navigation,
  PageContent,
  Paginated,
  ProductDetail,
  ProductSummary,
  ProjectDetail,
  ProjectSummary,
  Service,
  SiteSettings,
  TeamMember,
} from './types'

const FIVE_MIN = 5 * 60 * 1000

function previewFlag(): string | undefined {
  if (typeof window === 'undefined') return undefined
  return new URLSearchParams(window.location.search).get('preview') === '1' ? '1' : undefined
}

export const useSiteSettings = () =>
  useQuery({
    queryKey: ['site-settings'],
    queryFn: ({ signal }) => api.get<SiteSettings>('/site-settings/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useNavigation = () =>
  useQuery({
    queryKey: ['navigation'],
    queryFn: ({ signal }) => api.get<Navigation>('/navigation/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const usePage = (key: string) => {
  const preview = previewFlag()
  return useQuery({
    queryKey: ['page', key, preview],
    queryFn: ({ signal }) => api.get<PageContent>(`/pages/${key}/`, { preview }, signal),
    staleTime: FIVE_MIN,
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
  })
}

export const useServices = () =>
  useQuery({
    queryKey: ['services'],
    queryFn: ({ signal }) => api.get<Service[]>('/services/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useService = (slug: string) => {
  const preview = previewFlag()
  return useQuery({
    queryKey: ['service', slug, preview],
    queryFn: ({ signal }) => api.get<Service>(`/services/${slug}/`, { preview }, signal),
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
    enabled: !!slug,
  })
}

export interface ListFilters {
  search?: string
  category?: string
  lifecycle?: string
  kind?: string
  progress?: string
  page?: number
}

export const useProducts = (filters: ListFilters = {}) =>
  useQuery({
    queryKey: ['products', filters],
    queryFn: ({ signal }) =>
      api.get<Paginated<ProductSummary>>(
        '/products/',
        {
          search: filters.search,
          category__slug: filters.category,
          lifecycle: filters.lifecycle,
          page: filters.page,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  })

export const useProduct = (slug: string) => {
  const preview = previewFlag()
  return useQuery({
    queryKey: ['product', slug, preview],
    queryFn: ({ signal }) => api.get<ProductDetail>(`/products/${slug}/`, { preview }, signal),
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
  })
}

export const useProductCategories = () =>
  useQuery({
    queryKey: ['product-categories'],
    queryFn: ({ signal }) => api.get<Category[]>('/product-categories/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useProjects = (filters: ListFilters = {}) =>
  useQuery({
    queryKey: ['projects', filters],
    queryFn: ({ signal }) =>
      api.get<Paginated<ProjectSummary>>(
        '/projects/',
        {
          search: filters.search,
          category__slug: filters.category,
          kind: filters.kind,
          progress: filters.progress,
          page: filters.page,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  })

export const useProject = (slug: string) => {
  const preview = previewFlag()
  return useQuery({
    queryKey: ['project', slug, preview],
    queryFn: ({ signal }) => api.get<ProjectDetail>(`/projects/${slug}/`, { preview }, signal),
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
  })
}

export const useProjectCategories = () =>
  useQuery({
    queryKey: ['project-categories'],
    queryFn: ({ signal }) => api.get<Category[]>('/project-categories/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useTeam = () =>
  useQuery({
    queryKey: ['team'],
    queryFn: ({ signal }) => api.get<TeamMember[]>('/team/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useJobs = () =>
  useQuery({
    queryKey: ['careers'],
    queryFn: ({ signal }) => api.get<JobSummary[]>('/careers/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useJob = (slug: string) => {
  const preview = previewFlag()
  return useQuery({
    queryKey: ['career', slug, preview],
    queryFn: ({ signal }) => api.get<JobDetail>(`/careers/${slug}/`, { preview }, signal),
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
  })
}

export const useFaqs = () =>
  useQuery({
    queryKey: ['faqs'],
    queryFn: ({ signal }) => api.get<FAQ[]>('/faqs/', undefined, signal),
    staleTime: FIVE_MIN,
  })

/** Published legal pages only (the public endpoint never returns drafts). */
export const useLegalPages = () =>
  useQuery({
    queryKey: ['legal-pages'],
    queryFn: ({ signal }) => api.get<LegalPage[]>('/legal/', undefined, signal),
    staleTime: FIVE_MIN,
  })

export const useLegal = (slug: string) =>
  useQuery({
    queryKey: ['legal', slug],
    queryFn: ({ signal }) => api.get<LegalPage>(`/legal/${slug}/`, undefined, signal),
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
  })
