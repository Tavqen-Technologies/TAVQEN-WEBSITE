/**
 * Deep links into the contact form, so a visitor who clicks "Discuss web
 * development" or "Ask about Tavqen PDF" lands on a form that already knows
 * what they want to talk about. Everything stays editable in the form.
 */

export type ContactTopic = 'project' | 'general' | 'collaboration'

const TOPICS: ContactTopic[] = ['project', 'general', 'collaboration']

/** Project-type values accepted by the inquiry API (see InquiryForm PROJECT_TYPES). */
const PROJECT_TYPE_VALUES = ['web', 'mobile', 'software', 'game', 'design', 'backend', 'cloud', 'product', 'ai', 'other']

/** Service icon (set in the CMS) → inquiry project type. */
const ICON_TO_TYPE: Record<string, string> = { api: 'backend' }

export function projectTypeForService(icon: string | undefined): string | undefined {
  if (!icon) return undefined
  const v = ICON_TO_TYPE[icon] ?? icon
  return PROJECT_TYPE_VALUES.includes(v) ? v : undefined
}

export function contactHref({ topic, type, about }: { topic?: ContactTopic; type?: string; about?: string } = {}): string {
  const q = new URLSearchParams()
  if (topic) q.set('topic', topic)
  if (type) q.set('type', type)
  if (about) q.set('about', about)
  const s = q.toString()
  return `/contact${s ? `?${s}` : ''}#message`
}

/** Reads the deep-link parameters back, ignoring anything unexpected. */
export function readContactParams(params: URLSearchParams): { topic?: ContactTopic; type?: string; about?: string } {
  const topic = params.get('topic') as ContactTopic | null
  const type = params.get('type') ?? undefined
  const about = params.get('about')?.slice(0, 120) || undefined
  return {
    topic: topic && TOPICS.includes(topic) ? topic : undefined,
    type: type && PROJECT_TYPE_VALUES.includes(type) ? type : undefined,
    about,
  }
}
