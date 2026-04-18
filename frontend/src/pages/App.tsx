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
  { label: '1152 × 872', width: 1152, height: 872 },
  { label: '872 × 1152', width: 872, height: 1152 },
  { label: '1216 × 832', width: 1216, height: 832 },
  { label: '832 × 1216', width: 832, height: 1216 },
  { label: '1344 × 768', width: 1344, height: 768 },
  { label: '768 × 1344', width: 768, height: 1344 },
  { label: '1536 × 640', width: 1536, height: 640 },
  { label: '640 × 1536', width: 640, height: 1536 },
]

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: 'radial-gradient(circle at top, #1e1b4b 0%, #0f172a 35%, #020617 100%)',
  color: '#e5e7eb',
  fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
  margin: 0,
}

const shellStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: 1400,
  margin: '0 auto',
  padding: '24px 20px 48px',
  boxSizing: 'border-box',
}

const panelStyle: React.CSSProperties = {
  background: 'rgba(15, 23, 42, 0.82)',
  border: '1px solid rgba(148, 163, 184, 0.16)',
  borderRadius: 22,
  boxShadow: '0 24px 80px rgba(0,0,0,0.4)',
  backdropFilter: 'blur(10px)',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: 14,
  border: '1px solid #334155',
  background: '#020617',
  color: '#e5e7eb',
  boxSizing: 'border-box',
}

const labelStyle: React.CSSProperties = {
  display: 'grid',
  gap: 8,
  fontSize: 13,
  color: '#cbd5e1',
}

const buttonBase: React.CSSProperties = {
  border: 'none',
  borderRadius: 14,
  padding: '12px 16px',
  fontWeight: 700,
  cursor: 'pointer',
}

export function App() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [theme, setTheme] = useState('cinematic cyberpunk portrait')
  const [rawPrompt, setRawPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('lowres, bad anatomy, malformed hands, watermark, text')
  const [cfg, setCfg] = useState('8')
  const [seed, setSeed] = useState('')
  const [selectedResolution, setSelectedResolution] = useState<ResolutionPreset>(resolutionPresets[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const backendOrigin = useMemo(() => API_BASE.replace(/\/api$/, ''), [])

  async function loadDrafts() {
    try {
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, { headers: API_HEADERS })
      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}`)
      }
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
          workflow_name: 'basic_jolan_workflow.json',
          target_platforms: ['x', 'instagram', 'civitai', 'pinterest'],
          auto_enhance_prompt: true,
          cfg: cfg.trim() ? Number(cfg) : null,
          seed: seed.trim() ? Number(seed) : null,
          width: selectedResolution.width,
          height: selectedResolution.height,
        }),
      })
      if (!res.ok) {
        throw new Error(`Draft creation failed with ${res.status}`)
      }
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
      if (!res.ok) {
        throw new Error(`Delete failed with ${res.status}`)
      }
      setDrafts((current) => current.filter((draft) => draft.id !== id))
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
      if (!res.ok) {
        throw new Error(`Delete all failed with ${res.status}`)
      }
      setDrafts([])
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
    <main style={pageStyle}>
      <div style={shellStyle}>
        {error && (
          <div style={{ ...panelStyle, padding: 16, marginBottom: 20, borderColor: 'rgba(248, 113, 113, 0.45)', background: 'rgba(127, 29, 29, 0.28)', color: '#fecaca' }}>
            <strong>Something broke:</strong> {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 430px) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <section style={{ ...panelStyle, padding: 22, position: 'sticky', top: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <div style={{ fontSize: 22, fontWeight: 800 }}>Create</div>
              <span style={{ color: '#94a3b8', fontSize: 12 }}>{busy ? 'Working...' : 'Ready'}</span>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              <label style={labelStyle}>
                Theme
                <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Theme" style={inputStyle} />
              </label>

              <label style={labelStyle}>
                Positive prompt
                <textarea value={rawPrompt} onChange={(e) => setRawPrompt(e.target.value)} placeholder="Describe exactly what you want" rows={5} style={{ ...inputStyle, resize: 'vertical' }} />
              </label>

              <label style={labelStyle}>
                Negative prompt
                <textarea value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} placeholder="What to avoid" rows={4} style={{ ...inputStyle, resize: 'vertical' }} />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <label style={labelStyle}>
                  CFG
                  <input value={cfg} onChange={(e) => setCfg(e.target.value)} placeholder="8" style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  Seed
                  <input value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="Leave empty for random" style={inputStyle} />
                </label>
              </div>

              <div style={{ ...panelStyle, padding: 14, background: 'rgba(30, 41, 59, 0.45)', borderRadius: 18, boxShadow: 'none' }}>
                <div style={{ color: '#93c5fd', fontSize: 13, fontWeight: 700, marginBottom: 12 }}>SDXL Sizes W × H</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                  {resolutionPresets.map((preset) => {
                    const active = preset.width === selectedResolution.width && preset.height === selectedResolution.height
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setSelectedResolution(preset)}
                        style={{
                          ...buttonBase,
                          textAlign: 'left',
                          background: active ? 'linear-gradient(135deg, rgba(59,130,246,0.35), rgba(168,85,247,0.35))' : 'rgba(15, 23, 42, 0.95)',
                          color: active ? '#eff6ff' : '#cbd5e1',
                          border: active ? '1px solid rgba(96,165,250,0.7)' : '1px solid rgba(148,163,184,0.15)',
                          boxShadow: active ? '0 0 0 1px rgba(96,165,250,0.2) inset' : 'none',
                        }}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                onClick={createDraft}
                disabled={busy}
                style={{ ...buttonBase, background: 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)', color: 'white' }}
              >
                {busy ? 'Generating...' : 'Create Draft'}
              </button>

              <button
                onClick={deleteAllDrafts}
                disabled={busy || drafts.length === 0}
                style={{ ...buttonBase, background: '#111827', color: '#fca5a5', border: '1px solid #7f1d1d' }}
              >
                Delete all drafts
              </button>
            </div>
          </section>

          <section style={{ display: 'grid', gap: 18 }}>
            {drafts.length === 0 ? (
              <div style={{ ...panelStyle, padding: 28, color: '#94a3b8' }}>
                No drafts yet. Generate one and it’ll show up here with the image preview.
              </div>
            ) : (
              drafts.map((draft) => {
                const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                return (
                  <article key={draft.id} style={{ ...panelStyle, overflow: 'hidden' }}>
                    <div style={{ padding: 22, borderBottom: '1px solid rgba(148, 163, 184, 0.12)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 12 }}>
                        <div>
                          <div style={{ color: '#60a5fa', fontSize: 12, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8 }}>
                            Draft #{draft.id}
                          </div>
                          <h3 style={{ margin: 0, fontSize: 22 }}>{draft.title}</h3>
                        </div>
                        <button
                          onClick={() => deleteDraft(draft.id)}
                          disabled={busy}
                          style={{ ...buttonBase, background: '#111827', color: '#fca5a5', border: '1px solid rgba(248, 113, 113, 0.25)', padding: '10px 14px' }}
                        >
                          Delete
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                        <span style={{ background: 'rgba(96, 165, 250, 0.15)', color: '#93c5fd', padding: '6px 10px', borderRadius: 999, fontSize: 12 }}>
                          {draft.status}
                        </span>
                        {draft.target_platforms.map((platform) => (
                          <span key={platform} style={{ background: 'rgba(168, 85, 247, 0.14)', color: '#d8b4fe', padding: '6px 10px', borderRadius: 999, fontSize: 12 }}>
                            {platform}
                          </span>
                        ))}
                      </div>

                      <p style={{ margin: '0 0 12px', color: '#dbeafe', whiteSpace: 'pre-wrap' }}>{draft.caption}</p>
                      <p style={{ margin: 0, color: '#94a3b8' }}>{draft.hashtags}</p>
                    </div>

                    {imageSrc ? (
                      <div style={{ padding: 22 }}>
                        <img
                          src={imageSrc}
                          alt={draft.title}
                          style={{ width: '100%', maxHeight: 760, objectFit: 'contain', borderRadius: 18, display: 'block', background: '#020617' }}
                        />
                      </div>
                    ) : (
                      <div style={{ padding: 22, color: '#94a3b8' }}>No image preview available for this draft yet.</div>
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
