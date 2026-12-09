import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError, api } from '../../lib/api'
import type { SubmissionResult } from '../../lib/types'
import { useUiText, type Translate, type UiTextKey } from '../../lib/uiText'
import { ButtonLink } from '../site/primitives'
import { SelectField, TextAreaField, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'

/** Mirrors backend ProjectInquiry.ProjectType (values are validated server-side).
 *  Visible labels: Admin → Interface text → "Form: project inquiry" (inquiry.service_<value>). */
export const PROJECT_TYPES = [
  { value: 'web', label: 'Web application', icon: 'web' },
  { value: 'mobile', label: 'Mobile application', icon: 'mobile' },
  { value: 'software', label: 'Custom software', icon: 'code' },
  { value: 'ai', label: 'AI solutions & automation', icon: 'sparkles' },
  { value: 'game', label: 'Game development', icon: 'play' },
  { value: 'design', label: 'UI/UX design', icon: 'palette' },
  { value: 'backend', label: 'Backend & APIs', icon: 'database' },
  { value: 'cloud', label: 'Cloud & deployment', icon: 'cloud' },
  { value: 'product', label: 'Digital product', icon: 'product' },
  { value: 'other', label: 'Something else', icon: 'message' },
]
const BUDGETS = ['Under ₹50,000', '₹50,000 – ₹2 lakh', '₹2 lakh – ₹5 lakh', '₹5 lakh – ₹10 lakh', '₹10 lakh+', 'Not sure yet'].map((b) => ({ value: b, label: b }))
const TIMELINES = ['As soon as possible', '1 – 3 months', '3 – 6 months', '6+ months', 'Flexible'].map((t) => ({ value: t, label: t }))
const TOPICS = [
  { value: 'project', label: 'inquiry.topic_project', icon: 'rocket' },
  { value: 'general', label: 'inquiry.topic_general', icon: 'message' },
  { value: 'collaboration', label: 'inquiry.topic_collaboration', icon: 'users' },
] as const satisfies readonly { value: string; label: UiTextKey; icon: string }[]

/** Validation; messages are interface text so administrators can reword them. */
const makeSchema = (t: Translate) =>
  z
    .object({
      inquiry_type: z.enum(['project', 'general', 'collaboration']),
      name: z.string().trim().min(2, t('inquiry.err_name')).max(120),
      email: z.string().trim().email(t('inquiry.err_email')),
      phone: z.string().trim().max(40).regex(/^[\d+\-(). ]*$/, t('inquiry.err_phone')).optional().or(z.literal('')),
      company: z.string().trim().max(160).optional(),
      services: z.array(z.string()).max(10),
      description: z.string().trim().min(20, t('inquiry.err_description')).max(5000),
      budget_range: z.string().optional(),
      timeline: z.string().optional(),
      reference_url: z.string().trim().url(t('inquiry.err_url')).optional().or(z.literal('')),
      preferred_contact: z.enum(['email', 'phone', 'video']),
      website: z.string().optional(), // honeypot
    })
    .superRefine((v, ctx) => {
      if (v.inquiry_type === 'project' && !v.services.length) ctx.addIssue({ code: 'custom', path: ['services'], message: t('inquiry.err_services') })
      if (v.preferred_contact === 'phone' && !v.phone) ctx.addIssue({ code: 'custom', path: ['phone'], message: t('inquiry.err_phone_needed') })
    })

type Values = z.infer<ReturnType<typeof makeSchema>>
const FIELD_NAMES = new Set<string>(['inquiry_type', 'name', 'email', 'phone', 'company', 'services', 'description', 'budget_range', 'timeline', 'reference_url', 'preferred_contact', 'website'])

export function InquiryForm({
  defaultType = 'project',
  defaultProjectType = '',
  defaultMessage = '',
  embedded = false,
}: {
  defaultType?: Values['inquiry_type']
  /** Service preselected only when the visitor arrived from a specific service link. */
  defaultProjectType?: string
  /** Opening line for the message (e.g. "Regarding Tavqen PDF: "). */
  defaultMessage?: string
  /** Rendered inside a page-supplied card (reference "Project Inquiry" card): no own chrome. */
  embedded?: boolean
}) {
  const t = useUiText()
  const schema = useMemo(() => makeSchema(t), [t])
  const chrome = embedded ? 'tq-form-ref' : 'rounded-[26px] border border-[#E2E8F0] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.06)]'
  const [result, setResult] = useState<SubmissionResult | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const initialServices = PROJECT_TYPES.some((t) => t.value === defaultProjectType) ? [defaultProjectType] : []
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      inquiry_type: defaultType,
      preferred_contact: 'email',
      services: initialServices,
      description: defaultMessage,
      budget_range: '',
      timeline: '',
      website: '',
    },
  })
  const type = watch('inquiry_type')

  const onSubmit = async (values: Values) => {
    setFormError(null)
    const services = values.inquiry_type === 'project' ? values.services : []
    try {
      const res = await api.post<SubmissionResult>('/inquiries/', {
        ...values,
        services,
        project_type: services[0] ?? '',
      })
      setResult(res)
      reset({ ...values, services: [], description: '', name: '', email: '', phone: '', company: '', reference_url: '' })
    } catch (err) {
      if (err instanceof ApiError) {
        let mapped = false
        for (const key of Object.keys(err.fields ?? {})) {
          const target = key === 'project_type' ? 'services' : key
          if (FIELD_NAMES.has(target)) {
            setError(target as keyof Values, { message: err.fieldMessage(key) })
            mapped = true
          }
        }
        setFormError(mapped ? t('inquiry.err_fields') : err.message)
      } else {
        setFormError(t('inquiry.err_generic'))
      }
    }
  }

  if (result) {
    return (
      <div role="status" className={`tq-form flex flex-col items-start ${chrome} ${embedded ? 'py-6' : 'p-8 md:p-12'}`} data-testid="inquiry-success">
        <span className="flex w-12 h-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Icon name="check" size={22} strokeWidth={2.2} />
        </span>
        <h3 className="mt-6 text-[24px] font-bold text-[#0B132B]">{t('inquiry.success_title')}</h3>
        <p className="mt-2 max-w-md text-[14.5px] text-[#475569] leading-relaxed whitespace-pre-line">{t('inquiry.success_body')}</p>
        {result.reference && (
          <p className="mt-5 rounded-[14px] bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 text-[13.5px] text-[#475569]">
            {t('inquiry.reference')} <strong className="font-mono font-semibold text-[#0B132B]">{result.reference}</strong>
            <span className="block text-[12px] text-[#64748B]">{t('inquiry.reference_hint')}</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={() => setResult(null)} className="rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC]">
            {t('inquiry.send_another')}
          </button>
          <ButtonLink to="/" variant="secondary">
            {t('common.back_home')}
          </ButtonLink>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className={`tq-form relative ${embedded ? 'space-y-5' : 'space-y-7 p-5 sm:p-8'} ${chrome}`}
      aria-label={t('inquiry.form_label')}
    >
      <Controller
        control={control}
        name="inquiry_type"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2.5 text-sm font-semibold text-[#0B132B]">{t('inquiry.topic_legend')}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {TOPICS.map((o) => {
                const on = field.value === o.value
                return (
                  <label
                    key={o.value}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-[14px] border px-3.5 py-3 transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#0088CC] ${on ? 'border-[#007DBC] bg-[#F0F9FF] shadow-[0_0_0_3px_rgba(0,196,255,0.12)]' : 'border-[#7C8BA0] hover:border-[#007DBC]'}`}
                  >
                    <input type="radio" name="inquiry_type" value={o.value} checked={on} onChange={() => field.onChange(o.value)} className="sr-only" />
                    <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center ${on ? 'bg-[#007DBC] text-white' : 'bg-[#F1F5F9] text-[#475569]'}`} aria-hidden="true">
                      <Icon name={o.icon} size={15} strokeWidth={2} />
                    </span>
                    <span className="text-[13.5px] font-semibold text-[#0B132B]">{t(o.label)}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}
      />

      {type === 'project' && (
        <Controller
          control={control}
          name="services"
          render={({ field }) => {
            const toggle = (v: string) => field.onChange(field.value.includes(v) ? field.value.filter((x) => x !== v) : [...field.value, v])
            return (
              <fieldset aria-describedby={errors.services ? 'services-err' : 'services-hint'}>
                <legend className="mb-1 text-sm font-semibold text-[#0B132B]">
                  {t('inquiry.services_legend')} <span className="text-[#007DBC]" aria-hidden="true">*</span>
                </legend>
                <p id="services-hint" className="mb-2.5 text-[12px] text-[#64748B]">
                  {t('inquiry.services_hint')} {field.value.length > 0 && <span className="font-semibold text-[#007DBC]">{t('inquiry.services_selected', { count: field.value.length })}</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  {PROJECT_TYPES.map((pt) => {
                    const on = field.value.includes(pt.value)
                    return (
                      <label
                        key={pt.value}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-all has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#0088CC] ${on ? 'border-[#007DBC] bg-[#007DBC] text-white' : 'border-[#7C8BA0] bg-white text-[#334155] hover:border-[#007DBC] hover:text-[#007DBC]'}`}
                      >
                        <input type="checkbox" value={pt.value} checked={on} onChange={() => toggle(pt.value)} className="sr-only" />
                        <Icon name={on ? 'check' : pt.icon} size={13} strokeWidth={2.2} />
                        {t(`inquiry.service_${pt.value}` as UiTextKey)}
                      </label>
                    )
                  })}
                </div>
                {errors.services && (
                  <p id="services-err" role="alert" className="mt-2 text-xs font-medium text-danger">
                    {errors.services.message}
                  </p>
                )}
              </fieldset>
            )
          }}
        />
      )}

      <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <TextField label={t('inquiry.name')} required autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label={t('inquiry.email')} type="email" required autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label={t('inquiry.company')} optional autoComplete="organization" error={errors.company?.message} {...register('company')} />
        <TextField label={t('inquiry.phone')} type="tel" optional autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
      </div>
      {type === 'project' && (
        <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <SelectField label={t('inquiry.budget')} optional placeholder={t('inquiry.select')} options={BUDGETS.map((o, i) => ({ value: o.value, label: t(`inquiry.budget_${i + 1}` as UiTextKey) }))} {...register('budget_range')} />
          <SelectField label={t('inquiry.timeline')} optional placeholder={t('inquiry.select')} options={TIMELINES.map((o, i) => ({ value: o.value, label: t(`inquiry.timeline_${i + 1}` as UiTextKey) }))} {...register('timeline')} />
        </div>
      )}
      <TextAreaField
        label={type === 'project' ? t('inquiry.description_project') : t('inquiry.description_message')}
        required
        rows={6}
        hint={type === 'project' ? t('inquiry.description_hint') : undefined}
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <TextField label={t('inquiry.reference_url')} type="url" optional placeholder="https://" error={errors.reference_url?.message} {...register('reference_url')} />
        <SelectField
          label={t('inquiry.contact_method')}
          options={[
            { value: 'email', label: t('inquiry.contact_email') },
            { value: 'phone', label: t('inquiry.contact_phone') },
            { value: 'video', label: t('inquiry.contact_video') },
          ]}
          {...register('preferred_contact')}
        />
      </div>
      {/* Honeypot: hidden from people, tempting to bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      {formError && (
        <p role="alert" className="rounded-[12px] bg-danger-soft px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-col-reverse gap-4 border-t border-[#E2E8F0] pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <p className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
          <Icon name="shield" size={13} strokeWidth={2} /> {t('inquiry.privacy')}
        </p>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-gradient-to-r from-[#00D4FF] via-[#00A3E0] to-[#0088CC] text-white font-semibold text-xs sm:text-sm shadow-[0_8px_25px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.4)] hover:scale-[1.02] active:scale-95 disabled:opacity-70 disabled:hover:scale-100 transition-all cursor-pointer whitespace-nowrap"
        >
          {isSubmitting ? t('inquiry.sending') : t('inquiry.submit')}
          <Icon name={isSubmitting ? 'refresh' : 'send'} size={15} strokeWidth={2.2} className={isSubmitting ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
    </form>
  )
}
