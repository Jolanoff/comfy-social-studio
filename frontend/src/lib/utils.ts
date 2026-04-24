import type { PersistedPromptState } from './types'

export const STORAGE_KEY = 'comfy-social-studio:last-prompts'

export const defaultNegative = 'cleavage, cleavage cutout, (particles, adversarial_noise:1.2), multiple views, multiple angle, split view, grid view, two shot, outside border, picture frame, framed, border, letterboxed, pillarboxed, 2koma, modern, recent, old, oldest, cartoon, graphic, text, painting, crayon, graphite, abstract, glitch, deformed, mutated, ugly, disfigured, long body, lowres, bad anatomy, bad hands, missing fingers, extra fingers, 6 fingers, 4 fingers, bad feet, 6 toes, 4 toes, extra digits, extra toe, missing toe, fewer digits, cropped, very displeasing, (worst quality, bad quality:1.2), sketch, jpeg artifacts, signature, watermark, username, (censored, bar_censor, mosaic_censor:1.2), simple background, conjoined, bad ai-generated, body hair, embedding:NEGATIVE_HANDS, embedding:lazyneg,'

export const defaultPrompts: PersistedPromptState = {
  selectedThemeId: '',
  rawPrompt: 'masterpiece, dynamic pose, anime illustration, dramatic lighting, detailed character art',
  negativePrompt: defaultNegative,
}

export function loadStoredPrompts(): PersistedPromptState {
  if (typeof window === 'undefined') {
    return defaultPrompts
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultPrompts
    const parsed = JSON.parse(raw) as Partial<PersistedPromptState>
    return {
      selectedThemeId: parsed.selectedThemeId ?? defaultPrompts.selectedThemeId,
      rawPrompt: parsed.rawPrompt ?? defaultPrompts.rawPrompt,
      negativePrompt: parsed.negativePrompt ?? defaultPrompts.negativePrompt,
    }
  } catch {
    return defaultPrompts
  }
}

export function truncateText(value: string | null | undefined, limit: number) {
  const safe = (value || '').trim()
  if (!safe) return '—'
  return safe.length > limit ? `${safe.slice(0, limit).trim()}…` : safe
}

const AMSTERDAM_TIMEZONE = 'Europe/Amsterdam'

export function formatTimestamp(value?: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: AMSTERDAM_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  }).format(date)
}

export function utcToAmsterdamInputValue(iso: string | null | undefined) {
  const date = iso ? new Date(iso) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: AMSTERDAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || '00'
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}`
}

export function amsterdamInputToUtcIso(value: string) {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!match) return null
  const [, year, month, day, hour, minute] = match
  const approxUtc = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)))
  const amsterdamLocal = new Intl.DateTimeFormat('sv-SE', {
    timeZone: AMSTERDAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(approxUtc)
  const pick = (type: string) => amsterdamLocal.find((part) => part.type === type)?.value || '00'
  const renderedUtc = Date.UTC(Number(pick('year')), Number(pick('month')) - 1, Number(pick('day')), Number(pick('hour')), Number(pick('minute')))
  const wantedUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
  const corrected = new Date(approxUtc.getTime() - (renderedUtc - wantedUtc))
  return corrected.toISOString()
}
