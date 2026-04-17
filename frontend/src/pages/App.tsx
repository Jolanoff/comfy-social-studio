import React, { useEffect, useState } from 'react'

const API = 'http://127.0.0.1:8000/api'

export function App() {
  const [drafts, setDrafts] = useState<any[]>([])
  const [theme, setTheme] = useState('cinematic cyberpunk portrait')

  async function loadDrafts() {
    const res = await fetch(`${API}/drafts`)
    const data = await res.json()
    setDrafts(data)
  }

  async function createDraft() {
    await fetch(`${API}/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        theme,
        tone: 'aesthetic',
        workflow_name: 'example_workflow.json',
        target_platforms: ['x', 'instagram', 'civitai', 'pinterest'],
        auto_enhance_prompt: true,
      }),
    })
    await loadDrafts()
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  return (
    <main style={{ fontFamily: 'sans-serif', padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <h1>Comfy Social Studio</h1>
      <p>Draft-first image to social pipeline for ComfyUI.</p>
      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <input value={theme} onChange={(e) => setTheme(e.target.value)} style={{ flex: 1, padding: 8 }} />
        <button onClick={createDraft}>Create Draft</button>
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
