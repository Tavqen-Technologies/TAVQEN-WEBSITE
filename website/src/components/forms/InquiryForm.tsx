import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError, api } from '../../lib/api'
import type { SubmissionResult } from '../../lib/types'
import { Button, LinkButton } from '../ui/Button'
import { SegmentedField, SelectField, TextAreaField, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'

export const PROJECT_TYPES = [
  { value: 'web', label: 'Web application' },
  { value: 'mobile', label: 'Mobile application' },
  { value: 'software', label: 'Custom software' },
  { value: 'game', label: 'Game development' },
  { value: 'design', label: 'UI/UX design' },
  { value: 'backend', label: 'Backend & APIs' },
  { value: 'cloud', label: 'Cloud & deployment' },
  { value: 'product', label: 'Digital product' },
  { value: 'other', label: 'Something else' },
]
const BUDGETS = ['Under $5k', '$5k – $15k', '$15k – $50k', '$50k – $100k', '$100k+', 'Not sure yet'].map((b) => ({ value: b, label: b }))
const TIMELINES = ['As soon as possible', '1 – 3 months', '3 – 6 months', '6+ months', 'Flexible'].map((t) => ({ value: t, label: t }))

const schema = z
  .object({
    inquiry_type: z.enum(['project', 'general', 'collaboration']),
    name: z.string().trim().min(2, 'Please enter your name.').max(120),
    email: z.string().trim().email('Enter a valid email address.'),
    phone: z.string().trim().max(40).regex(/^[\d+\-(). ]*$/, 'Enter a valid phone number.').optional().or(z.literal('')),
    company: z.string().trim().max(160).optional(),
    project_type: z.string().optional(),
    description: z.string().trim().min(20, 'Please share at least a couple of sentences (20+ characters).').max(5000),
    budget_range: z.string().optional(),
    timeline: z.string().optional(),
    reference_url: z.string().trim().url('Enter a full URL, starting with https://').optional().or(z.literal('')),
    preferred_contact: z.enum(['email', 'phone', 'video']),
    website: z.string().optional(), // honeypot
  })
  .superRefine((v, ctx) => {
    if (v.inquiry_type === 'project' && !v.project_type) ctx.addIssue({ code: 'custom', path: ['project_type'], message: 'Select the type of project.' })
    if (v.preferred_contact === 'phone' && !v.phone) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Add a phone number so we can call you.' })
  })

type Values = z.infer<typeof schema>

export function InquiryForm({
  defaultType = 'project',
  defaultProjectType = '',
  defaultMessage = '',
}: {
  defaultType?: Values['inquiry_type']
  /** Preselected project type (from a "Discuss this service" link). */
  defaultProjectType?: string
  /** Opening line for the message (e.g. "Regarding Tavqen PDF: "). */
  defaultMessage?: string
}) {
  const [result, setResult] = useState<SubmissionResult | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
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
      project_type: defaultProjectType,
      description: defaultMessage,
      budget_range: '',
      timeline: '',
      website: '',
    },
  })
  const type = watch('inquiry_type')

  const onSubmit = async (values: Values) => {
    setFormError(null)
    try {
      const res = await api.post<SubmissionResult>('/inquiries/', {
        ...values,
        project_type: values.inquiry_type === 'project' ? values.project_type : values.project_type || '',
      })
      setResult(res)
      reset()
    } catch (err) {
      if (err instanceof ApiError) {
        let mapped = false
        for (const key of Object.keys(err.fields ?? {})) {
          if (key in schema.shape) {
            setError(key as keyof Values, { message: err.fieldMessage(key) })
            mapped = true
          }
        }
        setFormError(mapped ? 'Please correct the highlighted fields.' : err.message)
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    }
  }

  if (result) {
    return (
      <div role="status" className="flex flex-col items-start rounded-[var(--radius-xl)] border border-line bg-paper p-8 md:p-12" data-testid="inquiry-success">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Icon name="check" size={22} strokeWidth={2} />
        </span>
        <h3 className="mt-6 text-display-sm">Thank you — your message is with us.</h3>
        <p className="mt-3 max-w-md text-ink-2">We read every message and will reply using the contact method you chose.</p>
        {result.reference && (
          <p className="mt-5 rounded-[var(--radius-md)] bg-mist px-4 py-3 text-sm text-ink-2">
            Your reference: <strong className="font-semibold text-ink">{result.reference}</strong>
            <span className="block text-xs text-ink-3">Mention it if you follow up, so we can find your message quickly.</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setResult(null)}>
            Send another message
          </Button>
          <LinkButton to="/" variant="ghost">
            Back to home
          </LinkButton>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-7 rounded-[var(--radius-xl)] border border-line bg-paper p-6 shadow-[var(--shadow-xs)] sm:p-9" aria-label="Project inquiry form">
      <Controller
        control={control}
        name="inquiry_type"
        render={({ field }) => (
          <SegmentedField
            label="What would you like to talk about?"
            name="inquiry_type"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: 'project', label: 'Start a project' },
              { value: 'general', label: 'General inquiry' },
              { value: 'collaboration', label: 'Collaboration' },
            ]}
          />
        )}
      />
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <TextField label="Name" required autoComplete="name" error={errors.name?.message} {...register('name')} />
        <TextField label="Email" type="email" required autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField label="Company" optional autoComplete="organization" error={errors.company?.message} {...register('company')} />
        <TextField label="Phone" type="tel" optional autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
      </div>
      {type === 'project' && (
        <div className="grid gap-x-6 gap-y-6 sm:grid-cols-3">
          <SelectField label="Project type" required placeholder="Select…" options={PROJECT_TYPES} error={errors.project_type?.message} wrapperClassName="sm:col-span-1" {...register('project_type')} />
          <SelectField label="Budget range" optional placeholder="Select…" options={BUDGETS} {...register('budget_range')} />
          <SelectField label="Desired timeline" optional placeholder="Select…" options={TIMELINES} {...register('timeline')} />
        </div>
      )}
      <TextAreaField
        label={type === 'project' ? 'Project description' : 'Message'}
        required
        rows={6}
        hint={type === 'project' ? 'What are you building, who is it for, and what does success look like?' : undefined}
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
        <TextField label="Reference URL" type="url" optional placeholder="https://" error={errors.reference_url?.message} {...register('reference_url')} />
        <SelectField
          label="Preferred contact method"
          options={[
            { value: 'email', label: 'Email' },
            { value: 'phone', label: 'Phone' },
            { value: 'video', label: 'Video call' },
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
        <p role="alert" className="rounded-[var(--radius-md)] bg-danger-soft px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-col-reverse gap-5 border-t border-line pt-7 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <p className="text-xs text-ink-3">We only use your details to respond to this message.</p>
        <Button type="submit" size="lg" icon="arrowRight" loading={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send message'}
        </Button>
      </div>
    </form>
  )
}
