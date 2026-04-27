import React, { useMemo, useState } from 'react'
import { ConfirmModal } from './ConfirmModal'
import { SchedulePostModal } from './SchedulePostModal'
import type { Draft, PlatformConnection } from '../lib/types'
import { amsterdamInputToUtcIso, formatTimestamp, utcToAmsterdamInputValue } from '../lib/utils'

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

function buildCalendarDays(date: Date) {
  const first = startOfMonth(date)
  const last = endOfMonth(date)
  const startPad = (first.getDay() + 6) % 7
  const days: Array<{ key: string; date: Date; inMonth: boolean }> = []

  for (let i = 0; i < startPad; i += 1) {
    const day = new Date(first)
    day.setDate(first.getDate() - (startPad - i))
    days.push({ key: `prev-${i}`, date: day, inMonth: false })
  }

  for (let day = 1; day <= last.getDate(); day += 1) {
    days.push({ key: `current-${day}`, date: new Date(date.getFullYear(), date.getMonth(), day), inMonth: true })
  }

  while (days.length % 7 !== 0) {
    const next = new Date(last)
    next.setDate(last.getDate() + (days.length % 7))
    days.push({ key: `next-${days.length}`, date: next, inMonth: false })
  }

  return days
}

function toLocalInputValue(iso: string | null | undefined) {
  return utcToAmsterdamInputValue(iso)
}

function toUtcIso(value: string) {
  return amsterdamInputToUtcIso(value)
}

function nowLocalInputValue() {
  return utcToAmsterdamInputValue(new Date().toISOString())
}

function currentAmsterdamDate() {
  const stamp = utcToAmsterdamInputValue(new Date().toISOString())
  const [datePart] = stamp.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

function formatSlotTime(iso: string | null | undefined) {
  if (!iso) return 'Not scheduled'
  return formatTimestamp(iso, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) || 'Not scheduled'
}

function localDateKey(dateLike: Date | string) {
  const date = typeof dateLike === 'string' ? new Date(dateLike) : dateLike
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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
  quote_tweet_url?: string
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
  const [cursor, setCursor] = useState(() => new Date())
  const [selectedDraftIds, setSelectedDraftIds] = useState<number[]>([])
  const [scheduledFor, setScheduledFor] = useState(() => toLocalInputValue(approvedDrafts[0]?.scheduled_for) || nowLocalInputValue())
  const [caption, setCaption] = useState(approvedDrafts[0]?.caption ?? '')
  const [title, setTitle] = useState(approvedDrafts[0]?.title ?? '')
  const [hashtags, setHashtags] = useState(approvedDrafts[0]?.hashtags ?? '')
  const [quoteTweetUrl, setQuoteTweetUrl] = useState(approvedDrafts[0]?.quote_tweet_url ?? '')
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['instagram'])
  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [deleteDraftId, setDeleteDraftId] = useState<number | null>(null)
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null)
  const [draggingDraftId, setDraggingDraftId] = useState<number | null>(null)

  const scheduledDrafts = useMemo(() => approvedDrafts.filter((draft) => draft.scheduled_for && draft.status !== 'published'), [approvedDrafts])
  const selectableDrafts = useMemo(() => allDrafts.filter((draft) => Boolean(draft.image_url)), [allDrafts])
  const selectedDrafts = selectableDrafts.filter((draft) => selectedDraftIds.includes(draft.id))
  const leadDraft = selectedDrafts[0] ?? null
  const calendarDays = useMemo(() => buildCalendarDays(cursor), [cursor])
  const minDateTime = nowLocalInputValue()
  const connectedPlatformNames = useMemo(() => platforms.filter((platform) => platform.connected).map((platform) => platform.platform), [platforms])

  const draftsByDate = useMemo(() => {
    const map = new Map<string, Draft[]>()
    for (const draft of scheduledDrafts) {
      if (!draft.scheduled_for) continue
      const key = localDateKey(draft.scheduled_for)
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
    (!selectedPlatforms.includes('instagram') || selectedDraftIds.length > 0 || Boolean(editingDraft?.image_url))
  )

  function loadDraftIntoForm(draft: Draft) {
    const carouselIds = draft.carousel_draft_ids?.length ? draft.carousel_draft_ids : (draft.image_url ? [draft.id] : [])
    setEditingDraftId(draft.id)
    setSelectedDraftIds(carouselIds)
    setTitle(draft.title || '')
    setCaption(draft.caption || '')
    setHashtags(draft.hashtags || '')
    setQuoteTweetUrl(draft.quote_tweet_url || '')
    setScheduledFor(toLocalInputValue(draft.scheduled_for) || nowLocalInputValue())
    const nextPlatforms = (draft.target_platforms?.length ? draft.target_platforms : ['instagram']).filter((platform) => connectedPlatformNames.includes(platform))
    setSelectedPlatforms(nextPlatforms.length ? nextPlatforms : (connectedPlatformNames.includes('instagram') ? ['instagram'] : connectedPlatformNames.slice(0, 1)))
    setShowScheduleModal(true)
  }

  function openScheduleModal(date?: Date) {
    setEditingDraftId(null)
    setSelectedDraftIds([])
    setTitle('')
    setCaption('')
    setHashtags('')
    setQuoteTweetUrl('')
    setSelectedPlatforms(connectedPlatformNames.includes('instagram') ? ['instagram'] : connectedPlatformNames.slice(0, 1))
    if (date) {
      const today = currentAmsterdamDate()
      const base = date < today ? today : date
      const next = new Date(base)
      next.setHours(12, 0, 0, 0)
      const year = next.getFullYear()
      const month = String(next.getMonth() + 1).padStart(2, '0')
      const day = String(next.getDate()).padStart(2, '0')
      setScheduledFor(`${year}-${month}-${day}T12:00`)
    }
    setShowScheduleModal(true)
  }

  function handleDropOnDay(date: Date) {
    if (draggingDraftId == null) return
    const draft = scheduledDrafts.find((item) => item.id === draggingDraftId)
    if (!draft) return
    const current = draft.scheduled_for ? new Date(draft.scheduled_for) : new Date()
    const next = new Date(date)
    next.setHours(current.getHours(), current.getMinutes(), 0, 0)
    if (next < currentAmsterdamDate()) return
    onUpdateSchedule(draft.id, {
      title: draft.title,
      caption: draft.caption,
      hashtags: draft.hashtags,
      scheduled_for: next.toISOString(),
      target_platforms: draft.target_platforms,
      draft_ids: draft.carousel_draft_ids?.length ? draft.carousel_draft_ids : [draft.id],
      quote_tweet_url: draft.quote_tweet_url || '',
    })
    setDraggingDraftId(null)
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_380px]">
        <section className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-100">Scheduling dashboard</h2>
              <p className="mt-1 text-sm text-slate-400">Click a day to schedule, drag posts to move them, and edit each one cleanly from the queue.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">←</button>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm font-medium text-slate-100">{formatTimestamp(new Date(Date.UTC(cursor.getFullYear(), cursor.getMonth(), 1)).toISOString(), { month: 'long', year: 'numeric', day: undefined, hour: undefined, minute: undefined })}</div>
              <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">→</button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="py-2">{day}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-2 rounded-3xl border border-slate-800 bg-slate-950/35 p-2">
            {calendarDays.map(({ key, date, inMonth }) => {
              const dateKey = localDateKey(date)
              const items = draftsByDate.get(dateKey) ?? []
              const isPast = date < currentAmsterdamDate()
              return (
                <div
                  key={key}
                  onDragOver={(event) => {
                    if (!isPast) event.preventDefault()
                  }}
                  onDrop={() => !isPast && handleDropOnDay(date)}
                  className={`min-h-[126px] rounded-2xl border p-2 transition ${inMonth ? 'border-slate-800 bg-slate-950/55' : 'border-slate-900 bg-slate-950/25 text-slate-600'} ${isPast ? 'opacity-45' : 'hover:border-fuchsia-500/40 hover:bg-slate-900'}`}
                >
                  <button
                    type="button"
                    onClick={() => !isPast && openScheduleModal(date)}
                    disabled={isPast}
                    className="mb-2 flex w-full items-center justify-between text-left text-xs"
                  >
                    <span className="font-semibold">{date.getDate()}</span>
                    {items.length > 0 && <span className="rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-2 py-0.5 text-[10px] text-fuchsia-200">{items.length}</span>}
                  </button>
                  <div className="space-y-2">
                    {items.slice(0, 3).map((draft) => (
                      <button
                        key={draft.id}
                        draggable
                        onDragStart={() => setDraggingDraftId(draft.id)}
                        onDragEnd={() => setDraggingDraftId(null)}
                        onClick={() => loadDraftIntoForm(draft)}
                        className="block w-full rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-left text-[11px] text-slate-300 transition hover:border-fuchsia-500/40"
                      >
                        <div className="truncate font-semibold text-slate-100">{draft.title}</div>
                        <div className="mt-1 text-slate-400">{formatSlotTime(draft.scheduled_for)}</div>
                      </button>
                    ))}
                    {items.length === 0 && <div className="text-[11px] text-slate-500">{isPast ? 'Past day' : 'Click to schedule'}</div>}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">Scheduled queue</h3>
                <p className="text-sm text-slate-400">Edit, post now, or remove each scheduled item individually.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={onRunNow} disabled={busy} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50">Run due posts now</button>
                <button onClick={() => openScheduleModal()} disabled={busy} className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50">New scheduled post</button>
              </div>
            </div>
            {scheduledDrafts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 p-4 text-sm text-slate-400">No scheduled posts yet. Click a day in the calendar to add one.</div>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {scheduledDrafts.map((draft) => {
                  const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                  return (
                    <div key={draft.id} className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                      <button onClick={() => loadDraftIntoForm(draft)} className="h-20 w-16 overflow-hidden rounded-xl bg-slate-950">
                        {imageSrc ? <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-500">No preview</div>}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <button onClick={() => loadDraftIntoForm(draft)} className="truncate text-left text-sm font-semibold text-slate-100 hover:text-fuchsia-300">{draft.title}</button>
                          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{draft.status}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400">{draft.caption}</p>
                        <div className="mt-2 text-[11px] text-slate-400">{formatSlotTime(draft.scheduled_for)}</div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {splitTags(draft.hashtags).slice(0, 4).map((tag) => <span key={tag} className="rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-100">{tag}</span>)}
                        </div>
                        {draft.quote_tweet_url && <div className="mt-2 truncate text-[11px] text-sky-300">Quotes: {draft.quote_tweet_url}</div>}
                        {draft.delivery_error_message && <div className="mt-2 rounded-xl border border-red-500/30 bg-red-500/10 px-2 py-2 text-[11px] text-red-200">{draft.delivery_error_message}</div>}
                        {draft.carousel_draft_ids && draft.carousel_draft_ids.length > 1 && <div className="mt-2 text-[11px] text-fuchsia-300">Carousel with {draft.carousel_draft_ids.length} images</div>}
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          <button onClick={() => loadDraftIntoForm(draft)} className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-2 text-xs font-semibold text-fuchsia-200 transition hover:bg-fuchsia-500/20">Edit</button>
                          <button onClick={() => onPublishNow(draft.id)} disabled={busy} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50">Post now</button>
                          <button onClick={() => setDeleteDraftId(draft.id)} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-950/60">Delete scheduled post</button>
                        </div>
                      </div>
                    </div>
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
              <p className="mt-1 text-sm text-slate-400">Instagram first, but the connector layer is ready for more channels.</p>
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
          quoteTweetUrl={quoteTweetUrl}
          setQuoteTweetUrl={setQuoteTweetUrl}
          scheduledFor={scheduledFor}
          setScheduledFor={setScheduledFor}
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
            const effectiveDraftIds = selectedDraftIds.length ? selectedDraftIds : []
            const payload = { title, caption, hashtags, scheduled_for: toUtcIso(scheduledFor) || '', target_platforms: selectedPlatforms, draft_ids: effectiveDraftIds, quote_tweet_url: quoteTweetUrl.trim() }
            if (editingDraftId) {
              onUpdateSchedule(editingDraftId, payload)
            } else {
              onSchedule(selectedDraftIds[0] ?? 0, payload)
            }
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
          title="Delete scheduled post"
          description="Delete this scheduled draft from the calendar only? It will stay in approved drafts."
          confirmLabel="Delete"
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
