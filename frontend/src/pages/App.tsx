import React, { useEffect, useMemo, useState } from 'react'
import { API_BASE, API_HEADERS } from '../lib/api'

type Draft = {
  id: number
  title: string
  caption: string
  hashtags: string
  tone: string
  status: string
  target_platforms: string[]
  scheduled_for: string | null
  image_url?: string | null
  generation_mode?: string | null
  generation_reason?: string | null
  raw_prompt?: string | null
  enhanced_prompt?: string | null
  negative_prompt?: string | null
  is_favorite?: boolean
  requires_review?: boolean
  created_at?: string
}

type SavedCharacter = {
  id: number
  name: string
  positive_prompt: string
  negative_prompt?: string | null
  notes?: string | null
  preview_image_url?: string | null
  created_at?: string | null
  updated_at?: string | null
}

type PersistedPromptState = {
  theme: string
  rawPrompt: string
  negativePrompt: string
}

type ActiveView = 'gallery' | 'favorites' | 'characters'

const STORAGE_KEY = 'comfy-social-studio:last-prompts'

const defaultNegative = 'cleavage, cleavage cutout, (particles, adversarial_noise:1.2), multiple views, multiple angle, split view, grid view, two shot, outside border, picture frame, framed, border, letterboxed, pillarboxed, 2koma, modern, recent, old, oldest, cartoon, graphic, text, painting, crayon, graphite, abstract, glitch, deformed, mutated, ugly, disfigured, long body, lowres, bad anatomy, bad hands, missing fingers, extra fingers, 6 fingers, 4 fingers, bad feet, 6 toes, 4 toes, extra digits, extra toe, missing toe, fewer digits, cropped, very displeasing, (worst quality, bad quality:1.2), sketch, jpeg artifacts, signature, watermark, username, (censored, bar_censor, mosaic_censor:1.2), simple background, conjoined, bad ai-generated, body hair, embedding:NEGATIVE_HANDS, embedding:lazyneg,'

const defaultPrompts: PersistedPromptState = {
  theme: 'anime portrait concept',
  rawPrompt: 'masterpiece, dynamic pose, anime illustration, dramatic lighting, detailed character art',
  negativePrompt: defaultNegative,
}

function loadStoredPrompts(): PersistedPromptState {
  if (typeof window === 'undefined') {
    return defaultPrompts
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultPrompts
    const parsed = JSON.parse(raw) as Partial<PersistedPromptState>
    return {
      theme: parsed.theme ?? defaultPrompts.theme,
      rawPrompt: parsed.rawPrompt ?? defaultPrompts.rawPrompt,
      negativePrompt: parsed.negativePrompt ?? defaultPrompts.negativePrompt,
    }
  } catch {
    return defaultPrompts
  }
}

function truncateText(value: string | null | undefined, limit: number) {
  const safe = (value || '').trim()
  if (!safe) return '—'
  return safe.length > limit ? `${safe.slice(0, limit).trim()}…` : safe
}

function formatTimestamp(value?: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString()
}

function DraftCard({
  draft,
  backendOrigin,
  busy,
  onApprove,
  onDelete,
  onToggleFavorite,
  onViewDetails,
  onSaveCharacter,
}: {
  draft: Draft
  backendOrigin: string
  busy: boolean
  onApprove: (id: number) => void
  onDelete: (id: number) => void
  onToggleFavorite: (draft: Draft) => void
  onViewDetails: (draft: Draft) => void
  onSaveCharacter: (draft: Draft) => void
}) {
  const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
  const favorited = Boolean(draft.is_favorite)

  return (
    <article className="group relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-black/20 backdrop-blur">
      <div className="relative aspect-[4/5] overflow-hidden bg-slate-950">
        {imageSrc && !imageSrc.endsWith('mock-image.txt') ? (
          <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-400">
            {draft.generation_mode === 'mock-fallback'
              ? `Generation fell back to placeholder${draft.generation_reason ? `: ${draft.generation_reason}` : '.'}`
              : 'No image preview available yet.'}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent opacity-70" />

        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="rounded-full border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-100">
            #{draft.id}
          </span>
          <span className="rounded-full border border-slate-600 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200">
            {draft.status}
          </span>
          {favorited && (
            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">
              ★ Favorite
            </span>
          )}
        </div>

        <div className="absolute inset-x-3 bottom-3 flex translate-y-2 flex-wrap gap-2 opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <button
            onClick={() => onApprove(draft.id)}
            disabled={busy}
            className="pointer-events-auto rounded-xl bg-emerald-500/90 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Approve
          </button>
          <button
            onClick={() => onDelete(draft.id)}
            disabled={busy}
            className="pointer-events-auto rounded-xl bg-red-500/90 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-red-900/30 transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete
          </button>
          <button
            onClick={() => onViewDetails(draft)}
            className="pointer-events-auto rounded-xl bg-slate-100/90 px-3 py-2 text-xs font-semibold text-slate-900 shadow-lg transition hover:bg-white"
          >
            View details
          </button>
        </div>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-100">{draft.title}</h3>
            <p className="mt-1 text-xs text-slate-400">{formatTimestamp(draft.created_at) || 'Recently generated'}</p>
          </div>
          <button
            onClick={() => onToggleFavorite(draft)}
            disabled={busy}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
              favorited
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500 hover:bg-slate-900'
            }`}
          >
            {favorited ? 'Unfavorite' : 'Favorite'}
          </button>
        </div>

        <div className="space-y-2 text-xs text-slate-300">
          <div>
            <div className="mb-1 font-medium text-slate-400">Positive</div>
            <p className="line-clamp-3 leading-5">{truncateText(draft.enhanced_prompt || draft.raw_prompt || draft.caption, 140)}</p>
          </div>
          <div>
            <div className="mb-1 font-medium text-slate-400">Negative</div>
            <p className="line-clamp-2 leading-5 text-slate-400">{truncateText(draft.negative_prompt, 120)}</p>
          </div>
        </div>

        <button
          onClick={() => onSaveCharacter(draft)}
          className="w-full rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
        >
          Save character
        </button>
      </div>
    </article>
  )
}

export function App() {
  const stored = useMemo(() => loadStoredPrompts(), [])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [favorites, setFavorites] = useState<Draft[]>([])
  const [characters, setCharacters] = useState<SavedCharacter[]>([])
  const [theme, setTheme] = useState(stored.theme)
  const [rawPrompt, setRawPrompt] = useState(stored.rawPrompt)
  const [negativePrompt, setNegativePrompt] = useState(stored.negativePrompt)
  const [manualCharacterName, setManualCharacterName] = useState('')
  const [manualCharacterPrompt, setManualCharacterPrompt] = useState('')
  const [manualCharacterNegative, setManualCharacterNegative] = useState('')
  const [manualCharacterNotes, setManualCharacterNotes] = useState('')
  const [selectedDraft, setSelectedDraft] = useState<Draft | null>(null)
  const [activeView, setActiveView] = useState<ActiveView>('gallery')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const backendOrigin = useMemo(() => API_BASE.replace(/\/api$/, ''), [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const payload: PersistedPromptState = { theme, rawPrompt, negativePrompt }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  }, [theme, rawPrompt, negativePrompt])

  async function loadCharacters() {
    const res = await fetch(`${API_BASE}/characters`, { headers: API_HEADERS })
    if (!res.ok) throw new Error(`Characters returned ${res.status}`)
    const data = await res.json()
    setCharacters(data)
  }

  async function loadDrafts(opts?: { silent?: boolean }) {
    try {
      setError(null)
      if (opts?.silent) {
        setRefreshing(true)
      }

      const [draftRes, favoriteRes] = await Promise.all([
        fetch(`${API_BASE}/drafts`, { headers: API_HEADERS }),
        fetch(`${API_BASE}/favorites`, { headers: API_HEADERS }),
      ])

      if (!draftRes.ok) throw new Error(`Backend returned ${draftRes.status}`)
      if (!favoriteRes.ok) throw new Error(`Favorites returned ${favoriteRes.status}`)

      const draftData = await draftRes.json()
      const favoriteData = await favoriteRes.json()
      setDrafts(draftData)
      setFavorites(favoriteData)
      if (selectedDraft) {
        const nextSelected = draftData.find((draft: Draft) => draft.id === selectedDraft.id) || null
        setSelectedDraft(nextSelected)
      }
      await loadCharacters()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch drafts')
    } finally {
      if (opts?.silent) {
        setRefreshing(false)
      }
    }
  }

  async function createDraft() {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({
          theme,
          raw_prompt: rawPrompt.trim() || null,
          negative_prompt: negativePrompt.trim() || null,
          tone: 'aesthetic',
          workflow_name: 'jolan_advanced_workflow.json',
          target_platforms: ['x', 'instagram', 'civitai', 'pinterest'],
          auto_enhance_prompt: false,
          width: null,
          height: null,
        }),
      })
      if (!res.ok) throw new Error(`Draft creation failed with ${res.status}`)
      const created = await res.json()
      await loadDrafts()

      for (let attempt = 0; attempt < 8; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        const detailRes = await fetch(`${API_BASE}/drafts/${created.id}`, { headers: API_HEADERS })
        if (!detailRes.ok) continue
        const detail = await detailRes.json()
        await loadDrafts()
        if (detail.image_url && !String(detail.image_url).endsWith('mock-image.txt')) {
          break
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft')
    } finally {
      setBusy(false)
    }
  }

  async function patchDraft(id: number, payload: Record<string, unknown>) {
    const res = await fetch(`${API_BASE}/drafts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...API_HEADERS },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      throw new Error(`Update failed with ${res.status}`)
    }
  }

  async function approveDraft(id: number) {
    try {
      setBusy(true)
      setError(null)
      await patchDraft(id, { status: 'generated', requires_review: false })
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve draft')
    } finally {
      setBusy(false)
    }
  }

  async function toggleFavorite(draft: Draft) {
    try {
      setBusy(true)
      setError(null)
      await patchDraft(draft.id, { is_favorite: !draft.is_favorite })
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update favorite')
    } finally {
      setBusy(false)
    }
  }

  async function saveCharacter(draft: Draft) {
    const suggested = draft.title?.slice(0, 40)?.trim() || 'New character'
    const name = window.prompt('Character name', suggested)
    if (!name?.trim()) {
      return
    }

    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({ draft_id: draft.id, name: name.trim() }),
      })
      if (!res.ok) throw new Error(`Save character failed with ${res.status}`)
      await loadDrafts({ silent: true })
      setActiveView('characters')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save character')
    } finally {
      setBusy(false)
    }
  }

  async function createCharacterManually() {
    if (!manualCharacterName.trim() || !manualCharacterPrompt.trim()) {
      setError('Manual character creation needs a name and positive prompt')
      return
    }

    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({
          name: manualCharacterName.trim(),
          positive_prompt: manualCharacterPrompt.trim(),
          negative_prompt: manualCharacterNegative.trim() || null,
          notes: manualCharacterNotes.trim() || null,
        }),
      })
      if (!res.ok) throw new Error(`Manual character creation failed with ${res.status}`)
      setManualCharacterName('')
      setManualCharacterPrompt('')
      setManualCharacterNegative('')
      setManualCharacterNotes('')
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create character')
    } finally {
      setBusy(false)
    }
  }

  async function applyCharacter(character: SavedCharacter) {
    setRawPrompt(character.positive_prompt || '')
    setNegativePrompt(character.negative_prompt || defaultNegative)
    setTheme(character.name)
    setActiveView('gallery')
  }

  async function deleteCharacter(id: number) {
    if (!window.confirm(`Delete saved character #${id}?`)) {
      return
    }
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/characters/${id}`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete failed with ${res.status}`)
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete character')
    } finally {
      setBusy(false)
    }
  }

  async function deleteDraft(id: number) {
    if (!window.confirm(`Delete draft #${id}? This also removes its stored asset files.`)) {
      return
    }

    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts/${id}`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete failed with ${res.status}`)
      if (selectedDraft?.id === id) {
        setSelectedDraft(null)
      }
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAllDrafts() {
    if (!window.confirm('Delete all drafts? This also removes their stored asset and download files.')) {
      return
    }

    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete all failed with ${res.status}`)
      setSelectedDraft(null)
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete all drafts')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  const visibleDrafts = activeView === 'favorites' ? favorites : drafts

  return (
    <main className="min-h-screen bg-slate-950 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.20),_transparent_35%),radial-gradient(circle_at_right,_rgba(236,72,153,0.14),_transparent_30%)] text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6 lg:py-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Comfy Social Studio</h1>
            <p className="text-sm text-slate-400">Advanced ComfyUI workflow, remote-safe generation, and fast review.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveView('gallery')}
              className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'gallery' ? 'bg-indigo-500 text-white' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}
            >
              Gallery ({drafts.length})
            </button>
            <button
              onClick={() => setActiveView('favorites')}
              className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'favorites' ? 'bg-amber-500 text-slate-950' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}
            >
              Favorites ({favorites.length})
            </button>
            <button
              onClick={() => setActiveView('characters')}
              className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'characters' ? 'bg-sky-500 text-white' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}
            >
              Saved characters ({characters.length})
            </button>
            <button
              onClick={() => loadDrafts({ silent: true })}
              disabled={busy || refreshing}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            <span className="font-semibold">Something broke:</span> {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur lg:sticky lg:top-4 lg:h-fit">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Create draft</h2>
                <p className="text-xs text-slate-400">Last prompt is saved locally and restored after refresh.</p>
              </div>
              <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{busy ? 'Working…' : 'Ready'}</span>
            </div>

            <div className="space-y-4">
              <label className="block text-sm text-slate-300">
                <span className="mb-2 block font-medium">Theme</span>
                <input
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400"
                />
              </label>

              <label className="block text-sm text-slate-300">
                <span className="mb-2 block font-medium">Positive prompt</span>
                <textarea
                  value={rawPrompt}
                  onChange={(e) => setRawPrompt(e.target.value)}
                  rows={7}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400"
                />
              </label>

              <label className="block text-sm text-slate-300">
                <span className="mb-2 block font-medium">Negative prompt</span>
                <textarea
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  rows={8}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400"
                />
              </label>

              {characters.length > 0 && (
                <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 text-sm text-sky-100">
                  <div className="mb-2 font-semibold">Quick character reuse</div>
                  <div className="flex flex-wrap gap-2">
                    {characters.slice(0, 6).map((character) => (
                      <button
                        key={character.id}
                        onClick={() => applyCharacter(character)}
                        className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-100 transition hover:bg-sky-500/20"
                      >
                        {character.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-sm text-slate-400">
                Resolution stays fixed from the workflow JSON for now.
              </div>

              <div className="flex gap-3">
                <button
                  onClick={createDraft}
                  disabled={busy}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? 'Generating…' : 'Generate draft'}
                </button>
                <button
                  onClick={deleteAllDrafts}
                  disabled={busy || drafts.length === 0}
                  className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Clear all
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            {activeView === 'characters' && (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-slate-100">Create saved character</h2>
                  <p className="mt-1 text-sm text-slate-400">Make a reusable character directly here, even without a draft image yet.</p>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <label className="block text-sm text-slate-300">
                    <span className="mb-2 block font-medium">Character name</span>
                    <input
                      value={manualCharacterName}
                      onChange={(e) => setManualCharacterName(e.target.value)}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400"
                    />
                  </label>
                  <label className="block text-sm text-slate-300">
                    <span className="mb-2 block font-medium">Notes (optional)</span>
                    <input
                      value={manualCharacterNotes}
                      onChange={(e) => setManualCharacterNotes(e.target.value)}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400"
                    />
                  </label>
                  <label className="block text-sm text-slate-300 lg:col-span-2">
                    <span className="mb-2 block font-medium">Positive prompt</span>
                    <textarea
                      value={manualCharacterPrompt}
                      onChange={(e) => setManualCharacterPrompt(e.target.value)}
                      rows={5}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400"
                    />
                  </label>
                  <label className="block text-sm text-slate-300 lg:col-span-2">
                    <span className="mb-2 block font-medium">Negative prompt (optional)</span>
                    <textarea
                      value={manualCharacterNegative}
                      onChange={(e) => setManualCharacterNegative(e.target.value)}
                      rows={4}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400"
                    />
                  </label>
                </div>
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={createCharacterManually}
                    disabled={busy}
                    className="rounded-2xl bg-sky-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Create saved character
                  </button>
                </div>
              </div>
            )}

            {activeView === 'characters' ? (
              characters.length === 0 ? (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">
                  No saved characters yet. Save one from a draft you like or create one manually above.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {characters.map((character) => {
                    const imageSrc = character.preview_image_url ? `${backendOrigin}${character.preview_image_url}` : null
                    return (
                      <article key={character.id} className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-black/20 backdrop-blur">
                        <div className="relative aspect-[4/5] overflow-hidden bg-slate-950">
                          {imageSrc ? (
                            <img src={imageSrc} alt={character.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-400">No preview image yet.</div>
                          )}
                        </div>
                        <div className="space-y-3 px-4 py-4">
                          <div>
                            <h3 className="text-base font-semibold text-slate-100">{character.name}</h3>
                            <p className="mt-1 text-xs text-slate-400">{formatTimestamp(character.updated_at) || 'Saved recently'}</p>
                          </div>
                          <p className="text-xs leading-5 text-slate-300">{truncateText(character.positive_prompt, 180)}</p>
                          {character.notes && <p className="text-xs text-slate-400">{truncateText(character.notes, 120)}</p>}
                          <div className="grid gap-2 sm:grid-cols-2">
                            <button
                              onClick={() => applyCharacter(character)}
                              className="rounded-2xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400"
                            >
                              Use prompt
                            </button>
                            <button
                              onClick={() => deleteCharacter(character.id)}
                              className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-950/60"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )
            ) : visibleDrafts.length === 0 ? (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">
                {activeView === 'favorites' ? 'No favorites yet. Mark an image as favorite and it will show up here.' : 'No drafts yet. Generate one and it’ll appear here automatically.'}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visibleDrafts.map((draft) => (
                  <DraftCard
                    key={draft.id}
                    draft={draft}
                    backendOrigin={backendOrigin}
                    busy={busy}
                    onApprove={approveDraft}
                    onDelete={deleteDraft}
                    onToggleFavorite={toggleFavorite}
                    onViewDetails={setSelectedDraft}
                    onSaveCharacter={saveCharacter}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {selectedDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/40">
            <button
              onClick={() => setSelectedDraft(null)}
              className="absolute right-4 top-4 z-10 rounded-full border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900"
            >
              Close
            </button>

            <div className="grid max-h-[90vh] overflow-y-auto lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
              <div className="bg-slate-950 p-4 lg:p-6">
                {selectedDraft.image_url ? (
                  <img
                    src={`${backendOrigin}${selectedDraft.image_url}`}
                    alt={selectedDraft.title}
                    className="max-h-[78vh] w-full rounded-2xl object-contain"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 text-sm text-slate-400">
                    No image available.
                  </div>
                )}
              </div>

              <div className="space-y-5 p-5 lg:p-6">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Draft #{selectedDraft.id}</div>
                  <h3 className="text-xl font-semibold text-slate-100">{selectedDraft.title}</h3>
                  <p className="mt-2 text-sm text-slate-400">{formatTimestamp(selectedDraft.created_at) || 'Recently generated'}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-indigo-400/40 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
                    {selectedDraft.status}
                  </span>
                  {selectedDraft.target_platforms.map((platform) => (
                    <span key={platform} className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-medium text-fuchsia-200">
                      {platform}
                    </span>
                  ))}
                  {selectedDraft.is_favorite && (
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">
                      Favorite
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => approveDraft(selectedDraft.id)}
                    disabled={busy}
                    className="rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => toggleFavorite(selectedDraft)}
                    disabled={busy}
                    className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {selectedDraft.is_favorite ? 'Unfavorite' : 'Favorite'}
                  </button>
                  <button
                    onClick={() => saveCharacter(selectedDraft)}
                    className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20"
                  >
                    Save character
                  </button>
                  <button
                    onClick={() => deleteDraft(selectedDraft.id)}
                    disabled={busy}
                    className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>

                <div className="space-y-4 text-sm">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Positive prompt</div>
                    <p className="whitespace-pre-wrap leading-6 text-slate-200">{selectedDraft.enhanced_prompt || selectedDraft.raw_prompt || '—'}</p>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Negative prompt</div>
                    <p className="whitespace-pre-wrap leading-6 text-slate-300">{selectedDraft.negative_prompt || '—'}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
