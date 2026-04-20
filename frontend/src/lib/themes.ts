export type PromptTheme = {
  id: string
  label: string
  prompt: string
}

export const THEME_STORAGE_KEY = 'comfy-social-studio:themes'

export const DEFAULT_THEME_ID = 'masterpiece'

export const defaultThemes: PromptTheme[] = [
  {
    id: DEFAULT_THEME_ID,
    label: 'Masterpiece',
    prompt:
      '(masterpiece:1.2), best quality, ultra-detailed, 4k, 8k, ultra HD, very aesthetic, depth of field, cinematic lighting, soft lighting, bloom effect, ambient occlusion, ray tracing, detailed illustration, detailed background, intricate cinematic background, beautiful face, beautiful eyes, ultra-detailed eyes, eyelashes, cinematic composition, high-quality, extremely detailed CG, unity render.',
  },
]

export function loadThemes(): PromptTheme[] {
  if (typeof window === 'undefined') return defaultThemes
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (!raw) return defaultThemes
    const parsed = JSON.parse(raw) as PromptTheme[]
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultThemes
    return parsed.filter((theme) => theme?.id && theme?.label && theme?.prompt)
  } catch {
    return defaultThemes
  }
}

export function saveThemes(themes: PromptTheme[]) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themes))
}

export function buildThemeId(label: string) {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `theme-${Date.now()}`
}

export function stripThemePrompt(prompt: string, themePrompt?: string | null) {
  const base = prompt.trim()
  if (!themePrompt?.trim()) return base
  const themeChunk = themePrompt.trim()
  if (!base) return ''
  if (base === themeChunk) return ''
  if (base.startsWith(`${themeChunk}, `)) return base.slice(themeChunk.length + 2).trim()
  if (base.endsWith(`, ${themeChunk}`)) return base.slice(0, -(themeChunk.length + 2)).trim()
  return base.replace(themeChunk, '').replace(/^,?\s*|,\s*$/g, '').replace(/,\s*,/g, ',').trim()
}

export function applyThemePrompt(prompt: string, nextThemePrompt?: string | null, previousThemePrompt?: string | null) {
  const withoutPrevious = stripThemePrompt(prompt, previousThemePrompt)
  const nextChunk = nextThemePrompt?.trim()
  if (!nextChunk) return withoutPrevious
  if (!withoutPrevious) return nextChunk
  return `${nextChunk}, ${withoutPrevious}`
}
