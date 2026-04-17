import React, { useEffect, useState } from 'react'
import { API_BASE } from '../lib/api'

export function App() {
  const [drafts, setDrafts] = useState<any[]>([])
  const [theme, setTheme] = useState('cinematic cyberpunk portrait')
  const [rawPrompt, setRawPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('lowres, bad anatomy, malformed hands, watermark, text')
  const [cfg, setCfg] = useState('8')
  const [width, setWidth] = useState('512')
  const [height, setHeight] = useState('512')
  const [error, setError] = useState<string | null>(null)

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
    }
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  return (
    <main style={{ fontFamily: 'sans-serif', padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <h1>Comfy Social Studio</h1>
      <p>Draft-first image to social pipeline for ComfyUI.</p>
      <p><strong>Backend:</strong> {API_BASE}</p>
      {error && (
        <div style={{ background: '#fff0f0', border: '1px solid #ffb3b3', padding: 12, borderRadius: 8, marginBottom: 16 }}>
          <strong>Connection issue:</strong> {error}
        </div>
      )}
      <div style={{ display: 'grid', gap: 12, marginBottom: 24 }}>
        <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Theme" style={{ padding: 8 }} />
        <textarea value={rawPrompt} onChange={(e) => setRawPrompt(e.target.value)} placeholder="Positive prompt" rows={4} style={{ padding: 8, resize: 'vertical' }} />
        <textarea value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} placeholder="Negative prompt" rows={3} style={{ padding: 8, resize: 'vertical' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
          <input value={cfg} onChange={(e) => setCfg(e.target.value)} placeholder="CFG" style={{ padding: 8 }} />
          <input value={width} onChange={(e) => setWidth(e.target.value)} placeholder="Width" style={{ padding: 8 }} />
          <input value={height} onChange={(e) => setHeight(e.target.value)} placeholder="Height" style={{ padding: 8 }} />
        </div>
        <div>
          <button onClick={createDraft}>Create Draft</button>
        </div>
      </div>
      <section>
        <h2>Drafts</h2>
        <div style={{ display: 'grid', gap: 16 }}>
          {drafts.map((draft) => (
            <div key={draft.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16 }}>
              <strong>{draft.title}</strong>
              <p>{draft.caption}</p>
              <p>{draft.hashtags}</p>
              <small>Status: {draft.status} | Platforms: {draft.target_platforms.join(', ')}</small>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
