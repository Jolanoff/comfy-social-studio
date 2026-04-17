import React, { useEffect, useMemo, useState } from 'react'
import { API_BASE } from '../lib/api'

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

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: 'linear-gradient(180deg, #0f172a 0%, #111827 45%, #030712 100%)',
  color: '#e5e7eb',
  fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
  padding: '32px 20px 64px',
}

const shellStyle: React.CSSProperties = {
  maxWidth: 1240,
  margin: '0 auto',
}

const panelStyle: React.CSSProperties = {
  background: 'rgba(17, 24, 39, 0.85)',
  border: '1px solid rgba(148, 163, 184, 0.18)',
  borderRadius: 20,
  boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
  backdropFilter: 'blur(12px)',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: 12,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#e5e7eb',
  boxSizing: 'border-box',
}

const labelStyle: React.CSSProperties = {
  display: 'grid',
  gap: 8,
  fontSize: 14,
  color: '#cbd5e1',
}

const buttonBase: React.CSSProperties = {
  border: 'none',
  borderRadius: 12,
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
  const [width, setWidth] = useState('512')
  const [height, setHeight] = useState('512')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const backendOrigin = useMemo(() => API_BASE.replace(/\/api$/, ''), [])

  async function loadDrafts() {
    try {
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`)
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme,
          raw_prompt: rawPrompt.trim() || null,
          negative_prompt: negativePrompt.trim() || null,
          tone: 'aesthetic',
          workflow_name: 'basic_jolan_workflow.json',
          target_platforms: ['x', 'instagram', 'civitai', 'pinterest'],
          auto_enhance_prompt: true,
          cfg: cfg.trim() ? Number(cfg) : null,
          width: width.trim() ? Number(width) : null,
          height: height.trim() ? Number(height) : null,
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
      const res = await fetch(`${API_BASE}/drafts/${id}`, { method: 'DELETE' })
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
      const res = await fetch(`${API_BASE}/drafts`, { method: 'DELETE' })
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
        <section style={{ ...panelStyle, padding: 28, marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div>
              <div style={{ color: '#a78bfa', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', fontSize: 12, marginBottom: 10 }}>Comfy Social Studio</div>
              <h1 style={{ margin: 0, fontSize: 40, lineHeight: 1.05 }}>Draft-first social image pipeline</h1>
              <p style={{ color: '#94a3b8', marginTop: 12, maxWidth: 760 }}>
                Tune the prompt, generate an image through ComfyUI, preview the result, and manage drafts without digging through raw JSON.
              </p>
            </div>
            <div style={{ color: '#94a3b8', fontSize: 13 }}>
              <div><strong>Backend:</strong> {API_BASE}</div>
            </div>
          </div>
        </section>

        {error && (
          <div style={{ ...panelStyle, padding: 16, marginBottom: 24, borderColor: 'rgba(248, 113, 113, 0.45)', background: 'rgba(127, 29, 29, 0.3)', color: '#fecaca' }}>
            <strong>Something broke:</strong> {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 420px) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <section style={{ ...panelStyle, padding: 24, position: 'sticky', top: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ margin: 0, fontSize: 22 }}>Create draft</h2>
              <span style={{ color: '#94a3b8', fontSize: 13 }}>{busy ? 'Working...' : 'Ready'}</span>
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

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
                <label style={labelStyle}>
                  CFG
                  <input value={cfg} onChange={(e) => setCfg(e.target.value)} placeholder="8" style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  Width
                  <input value={width} onChange={(e) => setWidth(e.target.value)} placeholder="512" style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  Height
                  <input value={height} onChange={(e) => setHeight(e.target.value)} placeholder="512" style={inputStyle} />
                </label>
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
                style={{ ...buttonBase, background: '#1f2937', color: '#fca5a5', border: '1px solid #7f1d1d' }}
              >
                Delete all drafts
              </button>
            </div>
          </section>

          <section style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 24 }}>Drafts</h2>
                <p style={{ margin: '6px 0 0', color: '#94a3b8' }}>{drafts.length} total</p>
              </div>
            </div>

            {drafts.length === 0 ? (
              <div style={{ ...panelStyle, padding: 28, color: '#94a3b8' }}>
                No drafts yet. Generate one on the left and it’ll show up here with the image preview.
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
                        <div style={{ color: '#94a3b8', fontSize: 13, marginBottom: 10 }}>Generated image</div>
                        <img
                          src={imageSrc}
                          alt={draft.title}
                          style={{ width: '100%', maxHeight: 720, objectFit: 'contain', borderRadius: 16, display: 'block', background: '#020617' }}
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
