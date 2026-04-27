import React, { useEffect, useMemo, useState } from 'react'
import { DraftCard } from '../components/DraftCard'
import { CharacterCard } from '../components/CharacterCard'
import { DraftDetailsModal } from '../components/DraftDetailsModal'
import { ConfirmModal } from '../components/ConfirmModal'
import { SaveCharacterModal } from '../components/SaveCharacterModal'
import { ThemeModal } from '../components/ThemeModal'
import { SchedulingDashboard } from '../components/SchedulingDashboard'
import { UploadImageModal } from '../components/UploadImageModal'
import { API_BASE, API_HEADERS } from '../lib/api'
import { applyThemePrompt, buildThemeId, loadThemes, saveThemes, stripThemePrompt, type PromptTheme } from '../lib/themes'
import type { ActiveView, Draft, PlatformConnection, SavedCharacter } from '../lib/types'
import { defaultNegative, formatTimestamp, loadStoredPrompts } from '../lib/utils'

type PendingDelete =
  | { type: 'theme'; id: string; title: string; description: string }
  | { type: 'character'; id: number; title: string; description: string }
  | { type: 'draft'; id: number; title: string; description: string }
  | { type: 'scheduled-draft'; id: number; title: string; description: string }
  | { type: 'drafts'; title: string; description: string }
  | null

export function App() {
  const stored = useMemo(() => loadStoredPrompts(), [])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [favorites, setFavorites] = useState<Draft[]>([])
  const [characters, setCharacters] = useState<SavedCharacter[]>([])
  const [platforms, setPlatforms] = useState<PlatformConnection[]>([])
  const [themes, setThemes] = useState<PromptTheme[]>(() => loadThemes())
  const [selectedThemeId, setSelectedThemeId] = useState(stored.selectedThemeId)
  const [rawPrompt, setRawPrompt] = useState(stored.rawPrompt)
  const [negativePrompt, setNegativePrompt] = useState(stored.negativePrompt)
  const [manualCharacterName, setManualCharacterName] = useState('')
  const [manualCharacterPrompt, setManualCharacterPrompt] = useState('')
  const [manualCharacterNegative, setManualCharacterNegative] = useState('')
  const [manualCharacterNotes, setManualCharacterNotes] = useState('')
  const [selectedDraft, setSelectedDraft] = useState<Draft | null>(null)
  const [draftToSave, setDraftToSave] = useState<Draft | null>(null)
  const [showThemeModal, setShowThemeModal] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null)
  const [activeView, setActiveView] = useState<ActiveView>('gallery')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)

  const backendOrigin = useMemo(() => API_BASE.replace(/\/api$/, ''), [])
  const selectedTheme = themes.find((theme) => theme.id === selectedThemeId) || null

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem('comfy-social-studio:last-prompts', JSON.stringify({ selectedThemeId, rawPrompt, negativePrompt }))
  }, [selectedThemeId, rawPrompt, negativePrompt])

  useEffect(() => {
    saveThemes(themes)
  }, [themes])

  async function loadCharacters() {
    const res = await fetch(`${API_BASE}/characters`, { headers: API_HEADERS })
    if (!res.ok) throw new Error(`Characters returned ${res.status}`)
    setCharacters(await res.json())
  }

  async function loadPlatforms() {
    const res = await fetch(`${API_BASE}/platforms`, { headers: API_HEADERS })
    if (!res.ok) throw new Error(`Platforms returned ${res.status}`)
    setPlatforms(await res.json())
  }

  async function loadDrafts(opts?: { silent?: boolean }) {
    try {
      setError(null)
      if (opts?.silent) setRefreshing(true)
      const [draftRes, favoriteRes] = await Promise.all([
        fetch(`${API_BASE}/drafts`, { headers: API_HEADERS }),
        fetch(`${API_BASE}/favorites`, { headers: API_HEADERS }),
      ])
      if (!draftRes.ok) throw new Error(`Backend returned ${draftRes.status}`)
      if (!favoriteRes.ok) throw new Error(`Favorites returned ${favoriteRes.status}`)
      const draftData = await draftRes.json()
      setDrafts(draftData)
      setFavorites(await favoriteRes.json())
      if (selectedDraft) setSelectedDraft(draftData.find((draft: Draft) => draft.id === selectedDraft.id) || null)
      await Promise.all([loadCharacters(), loadPlatforms()])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch drafts')
    } finally {
      if (opts?.silent) setRefreshing(false)
    }
  }

  useEffect(() => {
    loadDrafts()
  }, [])

  function handleThemeChange(nextThemeId: string) {
    const previousThemePrompt = selectedTheme?.prompt || null
    const nextTheme = themes.find((theme) => theme.id === nextThemeId) || null
    const nextPrompt = applyThemePrompt(rawPrompt, nextTheme?.prompt || null, previousThemePrompt)
    setSelectedThemeId(nextThemeId)
    setRawPrompt(nextPrompt)
  }

  function openThemeModal() {
    setShowThemeModal(true)
  }

  function saveImportedTheme(payload: { label: string; prompt: string }) {
    if (!payload.label || !payload.prompt) return
    const theme: PromptTheme = { id: buildThemeId(payload.label), label: payload.label, prompt: payload.prompt }
    setThemes((current) => [...current.filter((item) => item.id !== theme.id), theme])
    setShowThemeModal(false)
  }

  function requestDeleteTheme() {
    if (!selectedThemeId) return
    const themeToDelete = themes.find((theme) => theme.id === selectedThemeId)
    if (!themeToDelete) return
    setPendingDelete({
      type: 'theme',
      id: themeToDelete.id,
      title: 'Delete theme',
      description: `Delete theme "${themeToDelete.label}"?`,
    })
  }

  async function createDraft() {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({
          theme: selectedTheme?.label || 'custom',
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
      await loadDrafts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft')
    } finally {
      setBusy(false)
    }
  }

  async function uploadImageDraft() {
    if (!uploadFile) return
    try {
      setBusy(true)
      setError(null)
      const formData = new FormData()
      formData.append('file', uploadFile)
      const res = await fetch(`${API_BASE}/drafts/upload`, {
        method: 'POST',
        headers: API_HEADERS,
        body: formData,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.detail || `Image upload failed with ${res.status}`)
      setShowUploadModal(false)
      setUploadFile(null)
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image draft')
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
    if (!res.ok) throw new Error(`Update failed with ${res.status}`)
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

  async function rejectApprovedDraft(id: number) {
    try {
      setBusy(true)
      setError(null)
      await patchDraft(id, { status: 'draft', requires_review: true, scheduled_for: null })
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove draft from approved')
    } finally {
      setBusy(false)
    }
  }

  async function connectPlatform(platform: string) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/platforms/${platform}/connect`, {
        method: 'POST',
        headers: API_HEADERS,
      })
      if (!res.ok) throw new Error(`Connect failed with ${res.status}`)
      const data = await res.json()
      if ((platform === 'instagram' || platform === 'x') && data?.message) {
        window.open(data.message, '_blank', 'noopener,noreferrer,width=720,height=820')
      }
      await loadPlatforms()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect platform')
    } finally {
      setBusy(false)
    }
  }

  async function disconnectPlatform(platform: string) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/platforms/${platform}/connect`, {
        method: 'DELETE',
        headers: API_HEADERS,
      })
      if (!res.ok) throw new Error(`Disconnect failed with ${res.status}`)
      await loadPlatforms()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect platform')
    } finally {
      setBusy(false)
    }
  }

  async function scheduleDraft(draftId: number, payload: { title: string; caption: string; hashtags: string; scheduled_for: string; target_platforms: string[]; draft_ids?: number[] }) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({ draft_id: draftId, ...payload }),
      })
      if (!res.ok) throw new Error(`Scheduling failed with ${res.status}`)
      await loadDrafts({ silent: true })
      setActiveView('schedule')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule post')
    } finally {
      setBusy(false)
    }
  }

  async function updateScheduledDraft(draftId: number, payload: { title: string; caption: string; hashtags: string; scheduled_for: string; target_platforms: string[]; draft_ids?: number[] }) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/schedule/${draftId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`Update scheduling failed with ${res.status}`)
      await loadDrafts({ silent: true })
      setActiveView('schedule')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update scheduled post')
    } finally {
      setBusy(false)
    }
  }

  async function runScheduleNow() {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/schedule/run`, {
        method: 'POST',
        headers: API_HEADERS,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.detail || `Publishing failed with ${res.status}`)
      await loadDrafts({ silent: true })
      if (data?.failed?.length) {
        setError(data.failed.map((item: { draft_id?: number; platform?: string; error_message?: string }) => `Draft ${item.draft_id || '?'} ${item.platform || ''}: ${item.error_message || 'Unknown publish error'}`).join(' | '))
      } else if (!data?.published?.length) {
        setError('No due scheduled posts were ready to publish.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run scheduled publishing')
    } finally {
      setBusy(false)
    }
  }

  async function publishScheduledDraftNow(draftId: number) {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/schedule/${draftId}/publish-now`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.detail || `Publishing failed with ${res.status}`)
      await loadDrafts({ silent: true })
      if (data?.failed?.length) {
        setError(data.failed.map((item: { draft_id?: number; platform?: string; error_message?: string }) => `Draft ${item.draft_id || '?'} ${item.platform || ''}: ${item.error_message || 'Unknown publish error'}`).join(' | '))
      } else if (!data?.published?.length) {
        setError('This scheduled post was not ready to publish.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish scheduled post now')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAllPublishedDrafts() {
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/published`, { method: 'DELETE', headers: API_HEADERS })
      if (!res.ok) throw new Error(`Delete published failed with ${res.status}`)
      await loadDrafts({ silent: true })
      setActiveView('published')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete published posts')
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

  function saveCharacter(draft: Draft) {
    setDraftToSave(draft)
  }

  async function submitSaveCharacter(name: string) {
    if (!draftToSave || !name.trim()) return
    try {
      setBusy(true)
      setError(null)
      const res = await fetch(`${API_BASE}/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...API_HEADERS },
        body: JSON.stringify({ draft_id: draftToSave.id, name: name.trim() }),
      })
      if (!res.ok) throw new Error(`Save character failed with ${res.status}`)
      await loadDrafts({ silent: true })
      setActiveView('characters')
      setDraftToSave(null)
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

  function applyCharacter(character: SavedCharacter) {
    setRawPrompt(character.positive_prompt || '')
    setNegativePrompt(character.negative_prompt || defaultNegative)
    setActiveView('gallery')
  }

  async function uploadCharacterImage(characterId: number, file: File) {
    try {
      setBusy(true)
      setError(null)
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`${API_BASE}/characters/${characterId}/preview`, {
        method: 'POST',
        headers: API_HEADERS,
        body: formData,
      })
      if (!res.ok) throw new Error(`Upload failed with ${res.status}`)
      await loadDrafts({ silent: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload character image')
    } finally {
      setBusy(false)
    }
  }

  function requestDeleteCharacter(id: number) {
    setPendingDelete({
      type: 'character',
      id,
      title: 'Delete saved character',
      description: `Delete saved character #${id}?`,
    })
  }

  function requestDeleteDraft(id: number) {
    setPendingDelete({
      type: 'draft',
      id,
      title: 'Delete draft',
      description: `Delete draft #${id}? This also removes its stored asset files.`,
    })
  }

  function requestDeleteScheduledDraft(id: number) {
    setPendingDelete({
      type: 'scheduled-draft',
      id,
      title: 'Delete scheduled post',
      description: `Delete scheduled post #${id} from the calendar only? It will stay in approved drafts.`,
    })
  }

  function requestDeleteAllDrafts() {
    setPendingDelete({
      type: 'drafts',
      title: 'Clear all drafts',
      description: 'Delete all drafts? This also removes their stored asset and download files.',
    })
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      setBusy(true)
      setError(null)
      if (pendingDelete.type === 'theme') {
        const themeToDelete = themes.find((theme) => theme.id === pendingDelete.id)
        if (themeToDelete) {
          setRawPrompt(stripThemePrompt(rawPrompt, themeToDelete.prompt))
          setSelectedThemeId('')
          setThemes((current) => current.filter((theme) => theme.id !== themeToDelete.id))
        }
      } else if (pendingDelete.type === 'character') {
        const res = await fetch(`${API_BASE}/characters/${pendingDelete.id}`, { method: 'DELETE', headers: API_HEADERS })
        if (!res.ok) throw new Error(`Delete failed with ${res.status}`)
        await loadDrafts({ silent: true })
      } else if (pendingDelete.type === 'draft') {
        const res = await fetch(`${API_BASE}/drafts/${pendingDelete.id}`, { method: 'DELETE', headers: API_HEADERS })
        if (!res.ok) throw new Error(`Delete failed with ${res.status}`)
        if (selectedDraft?.id === pendingDelete.id) setSelectedDraft(null)
        await loadDrafts({ silent: true })
      } else if (pendingDelete.type === 'scheduled-draft') {
        const res = await fetch(`${API_BASE}/schedule/${pendingDelete.id}`, { method: 'DELETE', headers: API_HEADERS })
        if (!res.ok) throw new Error(`Delete scheduled post failed with ${res.status}`)
        await loadDrafts({ silent: true })
      } else if (pendingDelete.type === 'drafts') {
        const res = await fetch(`${API_BASE}/drafts`, { method: 'DELETE', headers: API_HEADERS })
        if (!res.ok) throw new Error(`Delete all failed with ${res.status}`)
        setSelectedDraft(null)
        await loadDrafts({ silent: true })
      }
      setPendingDelete(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  const approvedDrafts = drafts.filter((draft) => draft.requires_review === false)
  const publishedDrafts = drafts.filter((draft) => draft.status === 'published')
  const galleryDrafts = drafts.filter((draft) => draft.requires_review || draft.status === 'generated' || draft.status === 'draft')
  const visibleDrafts = activeView === 'favorites' ? favorites : activeView === 'published' ? publishedDrafts : activeView === 'gallery' ? galleryDrafts : drafts

  return (
    <main className="min-h-screen bg-slate-950 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.20),_transparent_35%),radial-gradient(circle_at_right,_rgba(236,72,153,0.14),_transparent_30%)] text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6 lg:py-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Comfy Social Studio</h1>
            <p className="text-sm text-slate-400">Advanced ComfyUI workflow, remote-safe generation, and fast review.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setActiveView('gallery')} className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'gallery' ? 'bg-indigo-500 text-white' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}>Gallery ({galleryDrafts.length})</button>
            <button onClick={() => setActiveView('favorites')} className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'favorites' ? 'bg-amber-500 text-slate-950' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}>Favorites ({favorites.length})</button>
            <button onClick={() => setActiveView('characters')} className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'characters' ? 'bg-sky-500 text-white' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}>Saved characters ({characters.length})</button>
            <button onClick={() => setActiveView('schedule')} className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'schedule' ? 'bg-fuchsia-500 text-white' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}>Schedule ({approvedDrafts.length})</button>
            <button onClick={() => setActiveView('published')} className={`rounded-2xl px-3 py-2 text-sm font-medium transition ${activeView === 'published' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-slate-500 hover:bg-slate-800'}`}>Published ({publishedDrafts.length})</button>
            <button onClick={() => loadDrafts({ silent: true })} disabled={busy || refreshing} className="inline-flex items-center justify-center rounded-2xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50">{refreshing ? 'Refreshing…' : 'Refresh'}</button>
          </div>
        </div>

        {error && <div className="rounded-2xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"><span className="font-semibold">Something broke:</span> {error}</div>}

        <div className={`grid gap-6 ${activeView === 'schedule' || activeView === 'published' ? '' : 'lg:grid-cols-[420px_minmax(0,1fr)]'}`}>
          {activeView !== 'schedule' && activeView !== 'published' && <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur lg:sticky lg:top-4 lg:h-fit">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Create draft</h2>
                <p className="text-xs text-slate-400">Select a theme to append its enhancement tags into the prompt.</p>
              </div>
              <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{busy ? 'Working…' : 'Ready'}</span>
            </div>
            <div className="space-y-4">
              <div className="grid gap-3">
                <label className="block text-sm text-slate-300">
                  <span className="mb-2 block font-medium">Theme</span>
                  <select value={selectedThemeId} onChange={(e) => handleThemeChange(e.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400">
                    <option value="">Select Theme</option>
                    {themes.map((theme) => <option key={theme.id} value={theme.id}>{theme.label}</option>)}
                  </select>
                </label>
                <div className="flex gap-2">
                  <button onClick={openThemeModal} type="button" className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20">Add theme</button>
                  <button onClick={requestDeleteTheme} type="button" disabled={!selectedThemeId} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Delete theme</button>
                </div>
              </div>
              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Positive prompt</span><textarea value={rawPrompt} onChange={(e) => setRawPrompt(e.target.value)} rows={7} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400" /></label>
              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Negative prompt</span><textarea value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} rows={8} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-indigo-400" /></label>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-sm text-slate-400">Resolution stays fixed from the workflow JSON for now.</div>
              <div className="flex gap-3">
                <button onClick={createDraft} disabled={busy} className="flex-1 rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Generating…' : 'Generate draft'}</button>
                <button onClick={() => setShowUploadModal(true)} disabled={busy} className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50">Upload image</button>
                <button onClick={requestDeleteAllDrafts} disabled={busy || drafts.length === 0} className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Clear all</button>
              </div>
            </div>
          </section>}

          <section className="space-y-5">
            {activeView === 'characters' && (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-slate-100">Create saved character</h2>
                  <p className="mt-1 text-sm text-slate-400">Make a reusable character directly here, even without a draft image yet.</p>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Character name</span><input value={manualCharacterName} onChange={(e) => setManualCharacterName(e.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" /></label>
                  <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Notes (optional)</span><input value={manualCharacterNotes} onChange={(e) => setManualCharacterNotes(e.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" /></label>
                  <label className="block text-sm text-slate-300 lg:col-span-2"><span className="mb-2 block font-medium">Positive prompt</span><textarea value={manualCharacterPrompt} onChange={(e) => setManualCharacterPrompt(e.target.value)} rows={5} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" /></label>
                  <label className="block text-sm text-slate-300 lg:col-span-2"><span className="mb-2 block font-medium">Negative prompt (optional)</span><textarea value={manualCharacterNegative} onChange={(e) => setManualCharacterNegative(e.target.value)} rows={4} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" /></label>
                </div>
                <div className="mt-4 flex justify-end"><button onClick={createCharacterManually} disabled={busy} className="rounded-2xl bg-sky-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50">Create saved character</button></div>
              </div>
            )}

            {activeView === 'schedule' ? (
            <SchedulingDashboard
              approvedDrafts={approvedDrafts}
              allDrafts={drafts}
              backendOrigin={backendOrigin}
              platforms={platforms}
                onConnectPlatform={connectPlatform}
                onDisconnectPlatform={disconnectPlatform}
                onSchedule={scheduleDraft}
                onUpdateSchedule={updateScheduledDraft}
                onRunNow={runScheduleNow}
                onPublishNow={publishScheduledDraftNow}
                onDeleteScheduledDraft={requestDeleteScheduledDraft}
                onOpenUpload={() => setShowUploadModal(true)}
                busy={busy}
              />
            ) : activeView === 'published' ? (
              publishedDrafts.length === 0 ? <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">No published posts yet.</div> : <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20"><div className="flex items-center justify-between gap-4"><div><h2 className="text-lg font-semibold text-slate-100">Published posts</h2><p className="mt-1 text-sm text-slate-400">Clean history view with fast removal.</p></div><button onClick={deleteAllPublishedDrafts} disabled={busy || publishedDrafts.length === 0} className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Delete all published</button></div><div className="overflow-hidden rounded-2xl border border-slate-800"><table className="min-w-full divide-y divide-slate-800 text-sm"><thead className="bg-slate-950/80 text-left text-xs uppercase tracking-[0.16em] text-slate-400"><tr><th className="px-4 py-3">Post</th><th className="px-4 py-3">Platforms</th><th className="px-4 py-3">Published</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-800 bg-slate-950/40">{publishedDrafts.map((draft) => <tr key={draft.id} className="align-top"><td className="px-4 py-3"><div className="font-semibold text-slate-100">{draft.title}</div><div className="mt-1 max-w-xl text-xs text-slate-400 line-clamp-2">{draft.caption}</div></td><td className="px-4 py-3 text-slate-300">{draft.target_platforms.join(', ') || '—'}</td><td className="px-4 py-3 text-slate-300">{formatTimestamp(draft.updated_at) || '—'}</td><td className="px-4 py-3"><span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-200">{draft.status}</span></td><td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={() => setSelectedDraft(draft)} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">View</button><button onClick={() => requestDeleteDraft(draft.id)} disabled={busy} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Delete</button></div></td></tr>)}</tbody></table></div></div>
            ) : activeView === 'characters' ? (
              characters.length === 0 ? <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">No saved characters yet. Save one from a draft you like or create one manually above.</div> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{characters.map((character) => <CharacterCard key={character.id} character={character} backendOrigin={backendOrigin} onUse={applyCharacter} onDelete={requestDeleteCharacter} onUploadImage={uploadCharacterImage} />)}</div>
            ) : visibleDrafts.length === 0 ? (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-sm text-slate-400 shadow-2xl shadow-black/20">{activeView === 'favorites' ? 'No favorites yet. Mark an image as favorite and it will show up here.' : 'No drafts yet. Generate one and it’ll appear here automatically.'}</div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visibleDrafts.map((draft) => <DraftCard key={draft.id} draft={draft} backendOrigin={backendOrigin} busy={busy} onApprove={approveDraft} onReject={rejectApprovedDraft} onDelete={requestDeleteDraft} onToggleFavorite={toggleFavorite} onViewDetails={setSelectedDraft} onSaveCharacter={saveCharacter} />)}</div>
            )}
          </section>
        </div>
      </div>

      {selectedDraft && <DraftDetailsModal draft={selectedDraft} backendOrigin={backendOrigin} busy={busy} onClose={() => setSelectedDraft(null)} onApprove={approveDraft} onReject={rejectApprovedDraft} onToggleFavorite={toggleFavorite} onSaveCharacter={saveCharacter} onDelete={requestDeleteDraft} />}
      {showThemeModal && <ThemeModal onSubmit={saveImportedTheme} onClose={() => setShowThemeModal(false)} />}
      {showUploadModal && <UploadImageModal selectedFile={uploadFile} setSelectedFile={setUploadFile} busy={busy} onClose={() => setShowUploadModal(false)} onSubmit={uploadImageDraft} />}
      {draftToSave && <SaveCharacterModal defaultName={draftToSave.title?.slice(0, 40)?.trim() || 'New character'} onSubmit={submitSaveCharacter} onClose={() => setDraftToSave(null)} />}
      {pendingDelete && <ConfirmModal title={pendingDelete.title} description={pendingDelete.description} onConfirm={confirmDelete} onClose={() => setPendingDelete(null)} />}
    </main>
  )
}
