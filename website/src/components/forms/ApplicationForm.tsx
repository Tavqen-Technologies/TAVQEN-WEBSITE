import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError, request } from '../../lib/api'
import type { JobSummary, SubmissionResult } from '../../lib/types'
import { useUiText, type Translate } from '../../lib/uiText'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'

const MAX_MB = 5
const ACCEPT = ['.pdf', '.doc', '.docx']

/** Validation; messages are interface text so administrators can reword them. */
const makeSchema = (t: Translate) =>
  z.object({
    opening: z.string().optional(),
    position: z.string().trim().max(160).optional(),
    name: z.string().trim().min(2, t('inquiry.err_name')).max(120),
    email: z.string().trim().email(t('inquiry.err_email')),
    phone: z.string().trim().max(40).regex(/^[\d+\-(). ]*$/, t('inquiry.err_phone')).optional().or(z.literal('')),
    portfolio_url: z.string().trim().url(t('inquiry.err_url')).optional().or(z.literal('')),
    linkedin_url: z
      .string()
      .trim()
      .url(t('inquiry.err_url'))
      .refine((v) => v.toLowerCase().includes('linkedin.com'), t('apply.err_linkedin'))
      .optional()
      .or(z.literal('')),
    cover_message: z.string().trim().min(20, t('apply.err_cover')).max(5000),
    consent: z.boolean().refine((v) => v, t('apply.err_consent')),
    website: z.string().optional(),
  })
type Values = z.infer<ReturnType<typeof makeSchema>>
const FIELD_NAMES = new Set<string>(['opening', 'position', 'name', 'email', 'phone', 'portfolio_url', 'linkedin_url', 'cover_message', 'consent', 'website'])

export function ApplicationForm({ openings = [], fixedOpening }: { openings?: JobSummary[]; fixedOpening?: JobSummary }) {
  const t = useUiText()
  const schema = useMemo(() => makeSchema(t), [t])
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<SubmissionResult | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { opening: fixedOpening?.slug ?? '', consent: false, website: '' },
  })
  const selectedOpening = watch('opening')

  const pickFile = (f: File | null) => {
    setFileError(null)
    if (!f) return setFile(null)
    const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase()
    if (!ACCEPT.includes(ext)) {
      setFile(null)
      return setFileError(t('apply.err_file_type'))
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setFile(null)
      return setFileError(t('apply.err_file_size', { max: MAX_MB }))
    }
    setFile(f)
  }

  const onSubmit = async (values: Values) => {
    setFormError(null)
    if (!file) {
      setFileError(t('apply.err_file_missing'))
      return
    }
    const data = new FormData()
    // A typed role is hidden once a listed position is chosen; don't send a stale value.
    const payload = values.opening ? { ...values, position: '' } : values
    for (const [k, v] of Object.entries(payload)) {
      if (v === undefined || v === '') continue
      data.append(k, typeof v === 'boolean' ? String(v) : v)
    }
    data.append('resume', file)
    try {
      const res = await request<SubmissionResult>('/applications/', { method: 'POST', body: data })
      setResult(res)
      reset()
      setFile(null)
    } catch (err) {
      if (err instanceof ApiError) {
        let mapped = false
        for (const key of Object.keys(err.fields ?? {})) {
          if (key === 'resume') {
            setFileError(err.fieldMessage(key) ?? t('apply.invalid_file'))
            mapped = true
          } else if (FIELD_NAMES.has(key)) {
            setError(key as keyof Values, { message: err.fieldMessage(key) })
            mapped = true
          }
        }
        setFormError(mapped ? t('inquiry.err_fields') : err.message)
      } else setFormError(t('inquiry.err_generic'))
    }
  }

  if (result) {
    return (
      <div role="status" className="tq-form rounded-[26px] border border-[#E2E8F0] bg-white p-8 md:p-12 shadow-[0_24px_60px_rgba(15,23,42,0.06)]" data-testid="application-success">
        <span className="flex w-12 h-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Icon name="check" size={22} strokeWidth={2.2} />
        </span>
        <h3 className="mt-6 text-[24px] font-bold text-[#0B132B]">{t('apply.success_title')}</h3>
        <p className="mt-2 max-w-md text-[14.5px] text-[#475569] leading-relaxed">
          {t('apply.success_body')}
          {result.reference && (
            <>
              {' '}
              {t('apply.reference')} <strong className="font-mono font-semibold text-[#0B132B]">{result.reference}</strong>.
            </>
          )}
        </p>
        <button type="button" onClick={() => setResult(null)} className="mt-8 rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC]">
          {t('apply.another')}
        </button>
      </div>
    )
  }

  const fileId = 'resume-upload'
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="tq-form relative space-y-6 rounded-[26px] border border-[#E2E8F0] bg-white p-5 sm:p-8 shadow-[0_24px_60px_rgba(15,23,42,0.06)]" aria-label={t('apply.form_label')}>
      {fixedOpening ? (
        <p className="flex items-center gap-2 rounded-[14px] bg-[#F0F9FF] border border-[#00C4FF]/25 px-4 py-3 text-[13.5px] text-[#0B132B]">
          <Icon name="briefcase" size={15} strokeWidth={2} className="text-[#007DBC]" />
          {t('apply.applying_for')} <strong className="font-semibold">{fixedOpening.title}</strong>
        </p>
      ) : (
        <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
          {openings.length > 0 && (
            <SelectField
              label={t('apply.position')}
              placeholder={t('apply.general')}
              options={openings.map((o) => ({ value: o.slug, label: o.title }))}
              {...register('opening')}
            />
          )}
          {/* Only ask for a role in words when no listed position is selected */}
          {!selectedOpening && (
            <TextField label={t('apply.role_interest')} optional placeholder={t('apply.role_placeholder')} {...register('position')} wrapperClassName={openings.length ? '' : 'sm:col-span-2'} />
          )}
        </div>
      )}
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <TextField label={t('apply.name')} required autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label={t('apply.email')} type="email" required autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label={t('apply.phone')} type="tel" optional autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
        <TextField label={t('apply.portfolio')} type="url" optional placeholder="https://" error={errors.portfolio_url?.message} {...register('portfolio_url')} />
        <TextField label={t('apply.linkedin')} type="url" optional placeholder="https://linkedin.com/in/…" error={errors.linkedin_url?.message} {...register('linkedin_url')} wrapperClassName="sm:col-span-2" />
      </div>

      <div>
        <p className="mb-2.5 text-sm font-medium text-[#0B132B]" id={`${fileId}-label`}>
          {t('apply.resume')} <span className="text-accent" aria-hidden="true">*</span>
        </p>
        <label
          htmlFor={fileId}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pickFile(e.dataTransfer.files?.[0] ?? null)
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[16px] border-2 border-dashed bg-[#F8FAFC] px-6 py-8 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent hover:border-accent hover:bg-accent-soft ${
            fileError ? 'border-danger' : 'border-line-strong'
          }`}
        >
          <Icon name={file ? 'file' : 'upload'} size={22} className="text-accent" />
          {file ? (
            <span className="text-sm font-medium">
              {file.name} <span className="text-ink-3">({(file.size / 1024 / 1024).toFixed(1)} MB)</span>
            </span>
          ) : (
            <span className="text-sm text-ink-2">
              <span className="font-medium text-ink">{t('apply.choose_file')}</span> {t('apply.drag_here')}
            </span>
          )}
          <span className="text-xs text-ink-3">{t('apply.file_hint', { max: MAX_MB })}</span>
          <input
            ref={fileInput}
            id={fileId}
            type="file"
            accept={ACCEPT.join(',')}
            className="sr-only"
            aria-labelledby={`${fileId}-label`}
            aria-invalid={!!fileError || undefined}
            aria-describedby={fileError ? `${fileId}-err` : undefined}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {fileError && (
          <p id={`${fileId}-err`} role="alert" className="mt-1.5 text-xs font-medium text-danger">
            {fileError}
          </p>
        )}
      </div>

      <TextAreaField label={t('apply.cover')} required rows={6} hint={t('apply.cover_hint')} error={errors.cover_message?.message} {...register('cover_message')} />
      <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <CheckboxField
          label={t('apply.consent')}
          error={errors.consent?.message}
          {...register('consent')}
        />
      </div>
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
      <div className="flex justify-end border-t border-[#E2E8F0] pt-6">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-6 py-3 rounded-full tq-gradient-bg text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_30px_rgba(0,196,255,0.38)] hover:scale-[1.02] active:scale-95 disabled:opacity-70 disabled:hover:scale-100 transition-all cursor-pointer group"
        >
          {isSubmitting ? t('apply.submitting') : t('apply.submit')}
          <Icon name={isSubmitting ? 'refresh' : 'send'} size={15} strokeWidth={2.2} className={isSubmitting ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
    </form>
  )
}
