import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError, request } from '../../lib/api'
import type { JobSummary, SubmissionResult } from '../../lib/types'
import { Button } from '../ui/Button'
import { CheckboxField, SelectField, TextAreaField, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'

const MAX_MB = 5
const ACCEPT = ['.pdf', '.doc', '.docx']

const schema = z.object({
  opening: z.string().optional(),
  position: z.string().trim().max(160).optional(),
  name: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().max(40).regex(/^[\d+\-(). ]*$/, 'Enter a valid phone number.').optional().or(z.literal('')),
  portfolio_url: z.string().trim().url('Enter a full URL, starting with https://').optional().or(z.literal('')),
  linkedin_url: z
    .string()
    .trim()
    .url('Enter a full URL, starting with https://')
    .refine((v) => v.toLowerCase().includes('linkedin.com'), 'Enter a LinkedIn profile URL.')
    .optional()
    .or(z.literal('')),
  cover_message: z.string().trim().min(20, 'Tell us a little more (20+ characters).').max(5000),
  consent: z.boolean().refine((v) => v, 'Please confirm we may process your application.'),
  website: z.string().optional(),
})
type Values = z.infer<typeof schema>

export function ApplicationForm({ openings = [], fixedOpening }: { openings?: JobSummary[]; fixedOpening?: JobSummary }) {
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
      return setFileError('Upload your résumé as a PDF, DOC or DOCX file.')
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setFile(null)
      return setFileError(`Résumé must be smaller than ${MAX_MB} MB.`)
    }
    setFile(f)
  }

  const onSubmit = async (values: Values) => {
    setFormError(null)
    if (!file) {
      setFileError('Please attach your résumé.')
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
            setFileError(err.fieldMessage(key) ?? 'Invalid file.')
            mapped = true
          } else if (key in schema.shape) {
            setError(key as keyof Values, { message: err.fieldMessage(key) })
            mapped = true
          }
        }
        setFormError(mapped ? 'Please correct the highlighted fields.' : err.message)
      } else setFormError('Something went wrong. Please try again.')
    }
  }

  if (result) {
    return (
      <div role="status" className="rounded-[var(--radius-xl)] border border-line bg-paper p-8 md:p-12" data-testid="application-success">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Icon name="check" size={22} strokeWidth={2} />
        </span>
        <h3 className="mt-6 text-display-sm">Application received — thank you.</h3>
        <p className="mt-3 max-w-md text-ink-2">
          We’ll review it carefully and get in touch if there’s a match.
          {result.reference && (
            <>
              {' '}
              Reference: <strong className="font-semibold text-ink">{result.reference}</strong>.
            </>
          )}
        </p>
        <Button variant="secondary" className="mt-8" onClick={() => setResult(null)}>
          Submit another application
        </Button>
      </div>
    )
  }

  const fileId = 'resume-upload'
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-7 rounded-[var(--radius-xl)] border border-line bg-paper p-6 shadow-[var(--shadow-xs)] sm:p-9" aria-label="Job application form">
      {fixedOpening ? (
        <p className="rounded-[var(--radius-md)] bg-mist px-4 py-3 text-sm">
          Applying for <strong className="font-semibold">{fixedOpening.title}</strong>
        </p>
      ) : (
        <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
          {openings.length > 0 && (
            <SelectField
              label="Position"
              placeholder="General application"
              options={openings.map((o) => ({ value: o.slug, label: o.title }))}
              {...register('opening')}
            />
          )}
          {/* Only ask for a role in words when no listed position is selected */}
          {!selectedOpening && (
            <TextField label="Role you're interested in" optional placeholder="e.g. Frontend engineer" {...register('position')} wrapperClassName={openings.length ? '' : 'sm:col-span-2'} />
          )}
        </div>
      )}
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <TextField label="Full name" required autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label="Email" type="email" required autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label="Phone" type="tel" optional autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
        <TextField label="Portfolio URL" type="url" optional placeholder="https://" error={errors.portfolio_url?.message} {...register('portfolio_url')} />
        <TextField label="LinkedIn URL" type="url" optional placeholder="https://linkedin.com/in/…" error={errors.linkedin_url?.message} {...register('linkedin_url')} wrapperClassName="sm:col-span-2" />
      </div>

      <div>
        <p className="mb-2.5 text-sm font-medium" id={`${fileId}-label`}>
          Résumé <span className="text-accent" aria-hidden="true">*</span>
        </p>
        <label
          htmlFor={fileId}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pickFile(e.dataTransfer.files?.[0] ?? null)
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[var(--radius-md)] border border-dashed px-6 py-10 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent hover:border-accent hover:bg-accent-soft/50 ${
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
              <span className="font-medium text-ink">Choose a file</span> or drag it here
            </span>
          )}
          <span className="text-xs text-ink-3">PDF, DOC or DOCX · up to {MAX_MB} MB</span>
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

      <TextAreaField label="Cover message" required rows={6} hint="Tell us about yourself and why you’d like to work with us." error={errors.cover_message?.message} {...register('cover_message')} />
      <CheckboxField label="I agree that Tavqen Technology may store and process my application data for recruitment purposes." error={errors.consent?.message} {...register('consent')} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      {formError && (
        <p role="alert" className="rounded-[var(--radius-md)] bg-danger-soft px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex justify-end border-t border-line pt-7">
        <Button type="submit" size="lg" icon="arrowRight" loading={isSubmitting}>
          {isSubmitting ? 'Submitting…' : 'Submit application'}
        </Button>
      </div>
    </form>
  )
}
