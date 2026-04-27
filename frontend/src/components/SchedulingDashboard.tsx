import React, { useMemo, useState } from 'react'
import { ConfirmModal } from './ConfirmModal'
import { SchedulePostModal } from './SchedulePostModal'
import type { Draft, PlatformConnection } from '../lib/types'
import { amsterdamInputToUtcIso, formatTimestamp, utcToAmsterdamInputValue } from '../lib/utils'

function toLocalInputValue(iso: string | null | undefined) {
  return utcToAmsterdamInputValue(iso)
}

function toUtcIso(value: string) {
  return amsterdamInputToUtcIso(value)
}

function nowLocalInputValue() {
  return utcToAmsterdamInputValue(new Date().toISOString())
}

function todayAmsterdamKey() {
  return nowLocalInputValue().slice(0, 10)
}

function dateKeyFromInput(value: string) {
  return value.slice(0, 10)
}

function dateKeyFromIso(iso: string | null | undefined) {
  return iso ? utcToAmsterdamInputValue(iso).slice(0, 10) : ''
}

function addDaysToKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(year, (month || 1) - 1, day || 1)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function keyToNoonInput(dateKey: string) {
  return `${dateKey}T12:00`
}

function formatDayLabel(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const iso = new Date(Date.UTC(year, (month || 1) - 1, day || 1, 12, 0, 0)).toISOString()
  return formatTimestamp(iso, { weekday: 'long', month: 'long', day: 'numeric', year: undefined, hour: undefined, minute: undefined }) || dateKey
}

function formatSlotTime(iso: string | null | undefined) {
  if (!iso) return 'Not scheduled'
  return formatTimestamp(iso, {
    hour: '2-digit',
    minute: '2-digit',
    year: undefined,
    month: undefined,
    day: undefined,
  }) || 'Not scheduled'
}

function splitTags(hashtags: string) {
  return hashtags
    .split(/\s+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

type SchedulePayload = {
  title: string
  caption: string
  hashtags: string
  scheduled_for: string
  target_platforms: string[]
  draft_ids?: number[]
}

export function SchedulingDashboard({
  approvedDrafts,
  allDrafts,
  backendOrigin,
  platforms,
  onConnectPlatform,
  onDisconnectPlatform,
  onSchedule,
  onUpdateSchedule,
  onRunNow,
  busy,
  onPublishNow,
  onDeleteScheduledDraft,
  onOpenUpload,
}: {
  approvedDrafts: Draft[]
  allDrafts: Draft[]
  backendOrigin: string
  platforms: PlatformConnection[]
  onConnectPlatform: (platform: string) => void
  onDisconnectPlatform: (platform: string) => void
  onSchedule: (draftId: number, payload: SchedulePayload) => void
  onUpdateSchedule: (draftId: number, payload: SchedulePayload) => void
  onRunNow: () => void
  busy: boolean
  onPublishNow: (draftId: number) => void
  onDeleteScheduledDraft: (id: number) => void
  onOpenUpload: () => void
}) {
  const [selectedDay, setSelectedDay] = useState(todayAmsterdamKey())
  const [selectedDraftIds, setSelectedDraftIds] = useState<number[]>([])
  const [scheduledFor, setScheduledFor] = useState(() => toLocalInputValue(approvedDrafts[0]?.scheduled_for) || `${todayAmsterdamKey()}T12:00`)
  const [caption, setCaption] = useState(approvedDrafts[0]?.caption ?? '')
  const [title, setTitle] = useState(approvedDrafts[0]?.title ?? '')
  const [hashtags, setHashtags] = useState(approvedDrafts[0]?.hashtags ?? '')
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['instagram'])
  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [deleteDraftId, setDeleteDraftId] = useState<number | null>(null)
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null)

  const scheduledDrafts = useMemo(
    () => approvedDrafts.filter((draft) => draft.scheduled_for && draft.status !== 'published').sort((a, b) => String(a.scheduled_for).localeCompare(String(b.scheduled_for))),
    [approvedDrafts],
  )
  const selectableDrafts = useMemo(() => allDrafts.filter((draft) => Boolean(draft.image_url) && draft.requires_review === false), [allDrafts])
  const selectedDrafts = selectableDrafts.filter((draft) => selectedDraftIds.includes(draft.id))
  const minDateTime = nowLocalInputValue()
  const connectedPlatformNames = useMemo(() => platforms.filter((platform) => platform.connected).map((platform) => platform.platform), [platforms])
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDaysToKey(selectedDay, index)), [selectedDay])

  const draftsByDate = useMemo(() => {
    const map = new Map<string, Draft[]>()
    for (const draft of scheduledDrafts) {
      const key = dateKeyFromIso(draft.scheduled_for)
      if (!key) continue
      map.set(key, [...(map.get(key) ?? []), draft])
    }
    return map
  }, [scheduledDrafts])

  const editingDraft = editingDraftId ? scheduledDrafts.find((draft) => draft.id === editingDraftId) ?? null : null
  const scheduledForIso = toUtcIso(scheduledFor)
  const minDateTimeIso = toUtcIso(minDateTime)
  const canSchedule = Boolean(
    scheduledFor &&
    selectedPlatforms.length > 0 &&
    scheduledForIso &&
    minDateTimeIso &&
    new Date(scheduledForIso) >= new Date(minDateTimeIso) &&
    title.trim() &&
    (!selectedPlatforms.includes('instagram') || selectedDraftIds.length > 0 || Boolean(editingDraft?.image_url)),
  )

  function selectedIdsForDraft(draft: Draft) {
    return draft.carousel_draft_ids?.length ? draft.carousel_draft_ids : (draft.image_url ? [draft.id] : [])
  }

  function payloadForDraft(draft: Draft): SchedulePayload {
    return {
      title: draft.title,
      caption: draft.caption,
      hashtags: draft.hashtags,
      scheduled_for: draft.scheduled_for || new Date().toISOString(),
      target_platforms: draft.target_platforms?.length ? draft.target_platforms : connectedPlatformNames.slice(0, 1),
      draft_ids: selectedIdsForDraft(draft),
    }
  }

  function loadDraftIntoForm(draft: Draft) {
    setEditingDraftId(draft.id)
    setSelectedDraftIds(selectedIdsForDraft(draft))
    setTitle(draft.title || '')
    setCaption(draft.caption || '')
    setHashtags(draft.hashtags || '')
    setScheduledFor(toLocalInputValue(draft.scheduled_for) || nowLocalInputValue())
    const nextPlatforms = (draft.target_platforms?.length ? draft.target_platforms : ['instagram']).filter((platform) => connectedPlatformNames.includes(platform))
    setSelectedPlatforms(nextPlatforms.length ? nextPlatforms : (connectedPlatformNames.includes('instagram') ? ['instagram'] : connectedPlatformNames.slice(0, 1)))
    setShowScheduleModal(true)
  }

  function openScheduleModal(dateKey = selectedDay) {
    const safeDay = dateKey < todayAmsterdamKey() ? todayAmsterdamKey() : dateKey
    setEditingDraftId(null)
    setSelectedDraftIds([])
    setTitle('')
    setCaption('')
    setHashtags('')
    setSelectedPlatforms(connectedPlatformNames.includes('instagram') ? ['instagram'] : connectedPlatformNames.slice(0, 1))
    setScheduledFor(keyToNoonInput(safeDay))
    setShowScheduleModal(true)
  }

  function acceptScheduledDraft(draft: Draft) {
    if (!draft.scheduled_for) return
    onUpdateSchedule(draft.id, payloadForDraft(draft))
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_380px]">
        <section className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-100">Daily schedule</h2>
              <p className="mt-1 text-sm text-slate-400">A per-day queue of what is already scheduled. Click any card to edit the post, image, platforms, or time.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setSelectedDay(todayAmsterdamKey())} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">Today</button>
              <button onClick={() => setSelectedDay(addDaysToKey(selectedDay, -1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">← Day</button>
              <input type="date" value={selectedDay} onChange={(event) => setSelectedDay(event.target.value || todayAmsterdamKey())} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <button onClick={() => setSelectedDay(addDaysToKey(selectedDay, 1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">Day →</button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 rounded-3xl border border-slate-800 bg-slate-950/35 p-2">
            {days.map((dayKey) => {
              const count = draftsByDate.get(dayKey)?.length ?? 0
              const active = dayKey === selectedDay
              return (
                <button key={dayKey} onClick={() => setSelectedDay(dayKey)} className={`rounded-2xl border px-3 py-2 text-left text-sm transition ${active ? 'border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-100' : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'}`}>
                  <div className="font-semibold">{formatDayLabel(dayKey)}</div>
                  <div className="mt-1 text-xs text-slate-400">{count} scheduled</div>
                </button>
              )
            })}
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">{formatDayLabel(selectedDay)}</h3>
                <p className="text-sm text-slate-400">Review scheduled cards for this day. Accept keeps/refreshes it; decline removes it from the schedule.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={onRunNow} disabled={busy} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50">Run due posts now</button>
                <button onClick={() => openScheduleModal(selectedDay)} disabled={busy} className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50">New scheduled post</button>
              </div>
            </div>

            {(draftsByDate.get(selectedDay) ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-sm text-slate-400">Nothing scheduled for this day yet. Add a post to start filling the queue.</div>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {(draftsByDate.get(selectedDay) ?? []).map((draft) => {
                  const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                  return (
                    <button key={draft.id} type="button" onClick={() => loadDraftIntoForm(draft)} className="group flex gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-left transition hover:border-fuchsia-500/40 hover:bg-slate-900">
                      <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-950">
                        {imageSrc ? <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center px-2 text-center text-[10px] text-slate-500">Text only</div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-100 group-hover:text-fuchsia-200">{draft.title || 'Untitled post'}</div>
                            <div className="mt-1 text-xs font-semibold text-emerald-200">Posts at {formatSlotTime(draft.scheduled_for)}</div>
                          </div>
                          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{draft.status}</span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs text-slate-400">{draft.caption || 'No caption yet'}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(draft.target_platforms || []).map((platform) => <span key={platform} className="rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[10px] text-indigo-100">{platform}</span>)}
                          {splitTags(draft.hashtags).slice(0, 3).map((tag) => <span key={tag} className="rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-100">{tag}</span>)}
                        </div>
                        {draft.delivery_error_message && <div className="mt-2 rounded-xl border border-red-500/30 bg-red-500/10 px-2 py-2 text-[11px] text-red-200">{draft.delivery_error_message}</div>}
                        {draft.carousel_draft_ids && draft.carousel_draft_ids.length > 1 && <div className="mt-2 text-[11px] text-fuchsia-300">Carousel with {draft.carousel_draft_ids.length} images</div>}
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          <button type="button" onClick={(event) => { event.stopPropagation(); acceptScheduledDraft(draft) }} disabled={busy} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50">Accept</button>
                          <button type="button" onClick={(event) => { event.stopPropagation(); setDeleteDraftId(draft.id) }} disabled={busy} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Decline</button>
                          <button type="button" onClick={(event) => { event.stopPropagation(); onPublishNow(draft.id) }} disabled={busy} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50">Post now</button>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-slate-100">Platform connectors</h2>
              <p className="mt-1 text-sm text-slate-400">Connect the accounts that scheduled posts can publish to.</p>
            </div>
            <div className="space-y-3">
              {platforms.map((platform) => {
                const envConnected = platform.source === 'env' && platform.connected
                return (
                  <div key={platform.platform} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold capitalize text-slate-100">{platform.platform}</div>
                        <div className="mt-1 text-xs text-slate-400">{platform.account_handle || platform.message || 'Not connected yet'}</div>
                        {platform.source && <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">Source: {platform.source}</div>}
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${platform.connected ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border border-slate-700 bg-slate-900 text-slate-300'}`}>{platform.connected ? 'Connected' : 'Offline'}</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      {platform.connected ? (
                        envConnected ? (
                          <div className="rounded-2xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">Connected via env</div>
                        ) : (
                          <button onClick={() => onDisconnectPlatform(platform.platform)} disabled={busy} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Disconnect</button>
                        )
                      ) : (
                        <button onClick={() => onConnectPlatform(platform.platform)} disabled={busy} className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-2 text-xs font-semibold text-fuchsia-200 transition hover:bg-fuchsia-500/20 disabled:cursor-not-allowed disabled:opacity-50">Connect</button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </aside>
      </div>

      {showScheduleModal && (
        <SchedulePostModal
          availableDrafts={selectableDrafts}
          selectedDraftIds={selectedDraftIds}
          setSelectedDraftIds={setSelectedDraftIds}
          selectedDrafts={selectedDrafts}
          existingImageDraft={editingDraft && editingDraft.image_url ? editingDraft : null}
          backendOrigin={backendOrigin}
          title={title}
          setTitle={setTitle}
          caption={caption}
          setCaption={setCaption}
          hashtags={hashtags}
          setHashtags={setHashtags}
          scheduledFor={scheduledFor}
          setScheduledFor={(value) => { setScheduledFor(value); if (value) setSelectedDay(dateKeyFromInput(value)) }}
          minDateTime={minDateTime}
          selectedPlatforms={selectedPlatforms}
          setSelectedPlatforms={setSelectedPlatforms}
          platforms={platforms}
          busy={busy}
          canSchedule={canSchedule}
          onOpenUpload={onOpenUpload}
          submitLabel={editingDraftId ? 'Save changes' : 'Schedule post'}
          description={editingDraftId ? 'Edit the scheduled post, platforms, text, images, or publish time.' : 'Write the post, choose platforms, and optionally attach images. Instagram needs at least one image, X does not.'}
          onSchedule={() => {
            const payload = { title, caption, hashtags, scheduled_for: toUtcIso(scheduledFor) || '', target_platforms: selectedPlatforms, draft_ids: selectedDraftIds }
            if (editingDraftId) {
              onUpdateSchedule(editingDraftId, payload)
            } else {
              onSchedule(selectedDraftIds[0] ?? 0, payload)
            }
            setSelectedDay(dateKeyFromInput(scheduledFor))
            setShowScheduleModal(false)
            setEditingDraftId(null)
          }}
          onClose={() => {
            setShowScheduleModal(false)
            setEditingDraftId(null)
          }}
        />
      )}

      {deleteDraftId !== null && (
        <ConfirmModal
          title="Decline scheduled post"
          description="Remove this post from the schedule? The draft/image will stay available for later."
          confirmLabel="Decline"
          tone="danger"
          onConfirm={() => {
            onDeleteScheduledDraft(deleteDraftId)
            setDeleteDraftId(null)
          }}
          onClose={() => setDeleteDraftId(null)}
        />
      )}
    </div>
  )
}
