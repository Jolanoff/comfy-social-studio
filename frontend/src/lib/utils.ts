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

export function formatTimestamp(value?: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString()
}
