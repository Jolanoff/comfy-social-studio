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
}

type ResolutionPreset = {
  label: string
  width: number
  height: number
}

const resolutionPresets: ResolutionPreset[] = [
  { label: '768 × 1152', width: 768, height: 1152 },
  { label: '832 × 1216', width: 832, height: 1216 },
  { label: '1024 × 1024', width: 1024, height: 1024 },
  { label: '1152 × 1728', width: 1152, height: 1728 },
]

const defaultNegative = 'cleavage, cleavage cutout, (particles, adversarial_noise:1.2), multiple views, multiple angle, split view, grid view, two shot, outside border, picture frame, framed, border, letterboxed, pillarboxed, 2koma, modern, recent, old, oldest, cartoon, graphic, text, painting, crayon, graphite, abstract, glitch, deformed, mutated, ugly, disfigured, long body, lowres, bad anatomy, bad hands, missing fingers, extra fingers, 6 fingers, 4 fingers, bad feet, 6 toes, 4 toes, extra digits, extra toe, missing toe, fewer digits, cropped, very displeasing, (worst quality, bad quality:1.2), sketch, jpeg artifacts, signature, watermark, username, (censored, bar_censor, mosaic_censor:1.2), simple background, conjoined, bad ai-generated, body hair, embedding:NEGATIVE_HANDS, embedding:lazyneg,'

export function App() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [theme, setTheme] = useState('anime portrait concept')
  const [rawPrompt, setRawPrompt] = useState('masterpiece, dynamic pose, anime illustration, dramatic lighting, detailed character art')
  const [negativePrompt, setNegativePrompt] = useState(defaultNegative)
  const [selectedResolution, setSelectedResolution] = useState<ResolutionPreset>(resolutionPresets[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const backendOrigin = useMemo(() => API_BASE.replace(/\/api$/, ''), [])

  async function loadDrafts() {
    try {
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, { headers: API_HEADERS })
      if (!res.ok) throw new Error(`Backend returned ${res.status}`)
      const data = await res.json()
      setDrafts(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch drafts')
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
          auto_enhance_prompt: true,
          width: selectedResolution.width,
          height: selectedResolution.height,
        }),
      })
      if (!res.ok) throw new Error(`Draft creation failed with ${res.status}`)
      await loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft')
    } finally {
      setBusy(false)
    }
  }

  async function deleteDraft(id: number) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts/${id}`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete failed with ${res.status}`)
      await loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAllDrafts() {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete all failed with ${res.status}`)
      await loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete all drafts')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  return (
    <main className="min-h-screen bg-slate-950 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.20),_transparent_35%),radial-gradient(circle_at_right,_rgba(236,72,153,0.14),_transparent_30%)] text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6 lg:py-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Comfy Social Studio</h1>
          <p className="text-sm text-slate-400">Advanced ComfyUI workflow, remote-safe generation, and fast review.</p>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            <span className="font-semibold">Something broke:</span> {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur lg:sticky lg:top-4 lg:h-fit">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Create draft</h2>
                <p className="text-xs text-slate-400">Only prompt and size are exposed. Workflow defaults stay in ComfyUI JSON.</p>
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

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 text-sm font-medium text-slate-200">Resolution</div>
                <div className="grid grid-cols-2 gap-3">
                  {resolutionPresets.map((preset) => {
                    const active = preset.width === selectedResolution.width && preset.height === selectedResolution.height
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setSelectedResolution(preset)}
                        className={`rounded-2xl border px-4 py-3 text-left text-sm font-medium transition ${
                          active
                            ? 'border-indigo-400 bg-indigo-500/20 text-indigo-100'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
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
            {drafts.length === 0 ? (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">
                No drafts yet. Generate one and it’ll appear here automatically.
              </div>
            ) : (
              drafts.map((draft) => {
                const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                return (
                  <article key={draft.id} className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-black/20 backdrop-blur">
                    <div className="border-b border-slate-800 px-5 py-4">
                      <div className="mb-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Draft #{draft.id}</div>
                          <h3 className="text-xl font-semibold text-slate-100">{draft.title}</h3>
                        </div>
                        <button
                          onClick={() => deleteDraft(draft.id)}
                          disabled={busy}
                          className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm font-medium text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>

                      <div className="mb-4 flex flex-wrap gap-2">
                        <span className="rounded-full border border-indigo-400/40 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
                          {draft.status}
                        </span>
                        {draft.target_platforms.map((platform) => (
                          <span key={platform} className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-medium text-fuchsia-200">
                            {platform}
                          </span>
                        ))}
                      </div>

                      <p className="mb-3 whitespace-pre-wrap text-sm leading-6 text-slate-200">{draft.caption}</p>
                      <p className="text-sm text-slate-400">{draft.hashtags}</p>
                    </div>

                    {imageSrc ? (
                      <div className="px-5 py-5">
                        <img
                          src={imageSrc}
                          alt={draft.title}
                          className="block max-h-[820px] w-full rounded-2xl bg-slate-950 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="px-5 py-5 text-sm text-slate-400">No image preview available yet.</div>
                    )}
                  </article>
                )
              })
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
