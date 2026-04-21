import React, { useMemo, useState } from 'react'
import type { Draft, PlatformConnection } from '../lib/types'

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
  if (!iso) return ''
  const date = new Date(iso)
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60000)
  return local.toISOString().slice(0, 16)
}

function toUtcIso(value: string) {
  if (!value) return null
  return new Date(value).toISOString()
}

function formatSlotTime(iso: string | null | undefined) {
  if (!iso) return 'Not scheduled'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

function splitTags(hashtags: string) {
  return hashtags
    .split(/\s+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function SchedulingDashboard({
  approvedDrafts,
  backendOrigin,
  platforms,
  onConnectPlatform,
  onDisconnectPlatform,
  onSchedule,
  onRunNow,
  busy,
  onConnectPlatformWithToken,
}: {
  approvedDrafts: Draft[]
  backendOrigin: string
  platforms: PlatformConnection[]
  onConnectPlatform: (platform: string) => void
  onDisconnectPlatform: (platform: string) => void
  onSchedule: (draftId: number, payload: { title: string; caption: string; hashtags: string; scheduled_for: string; target_platforms: string[] }) => void
  onRunNow: () => void
  busy: boolean
  onConnectPlatformWithToken: (platform: string, payload: { access_token: string; account_label?: string; account_handle?: string; instagram_account_id?: string; page_name?: string }) => void
}) {
  const [cursor, setCursor] = useState(() => new Date())
  const [selectedDraftId, setSelectedDraftId] = useState<number>(approvedDrafts[0]?.id ?? 0)
  const [scheduledFor, setScheduledFor] = useState(() => toLocalInputValue(approvedDrafts[0]?.scheduled_for))
  const [caption, setCaption] = useState(approvedDrafts[0]?.caption ?? '')
  const [title, setTitle] = useState(approvedDrafts[0]?.title ?? '')
  const [hashtags, setHashtags] = useState(approvedDrafts[0]?.hashtags ?? '')
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['instagram'])
  const [manualToken, setManualToken] = useState('')
  const [manualAccountLabel, setManualAccountLabel] = useState('')
  const [manualAccountHandle, setManualAccountHandle] = useState('')
  const [manualInstagramAccountId, setManualInstagramAccountId] = useState('')
  const [manualPageName, setManualPageName] = useState('')

  const scheduledDrafts = useMemo(() => approvedDrafts.filter((draft) => draft.scheduled_for), [approvedDrafts])
  const selectedDraft = approvedDrafts.find((draft) => draft.id === selectedDraftId) ?? approvedDrafts[0] ?? null
  const calendarDays = useMemo(() => buildCalendarDays(cursor), [cursor])

  React.useEffect(() => {
    if (!selectedDraft && approvedDrafts[0]) {
      setSelectedDraftId(approvedDrafts[0].id)
      return
    }
    if (!selectedDraft) return
    setTitle(selectedDraft.title)
    setCaption(selectedDraft.caption)
    setHashtags(selectedDraft.hashtags)
    setScheduledFor(toLocalInputValue(selectedDraft.scheduled_for))
  }, [selectedDraft?.id, approvedDrafts.length])

  const draftsByDate = useMemo(() => {
    const map = new Map<string, Draft[]>()
    for (const draft of scheduledDrafts) {
      if (!draft.scheduled_for) continue
      const key = new Date(draft.scheduled_for).toISOString().slice(0, 10)
      map.set(key, [...(map.get(key) ?? []), draft])
    }
    return map
  }, [scheduledDrafts])

  const connectedInstagram = platforms.find((platform) => platform.platform === 'instagram')

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_380px]">
      <section className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Scheduling dashboard</h2>
            <p className="mt-1 text-sm text-slate-400">Approved images only. Map content into a publish calendar and trigger Instagram-first delivery.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">←</button>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm font-medium text-slate-100">{cursor.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</div>
            <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">→</button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="py-2">{day}</div>)}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map(({ key, date, inMonth }) => {
            const dateKey = date.toISOString().slice(0, 10)
            const items = draftsByDate.get(dateKey) ?? []
            return (
              <div key={key} className={`min-h-[126px] rounded-2xl border p-2 ${inMonth ? 'border-slate-800 bg-slate-950/55' : 'border-slate-900 bg-slate-950/25 text-slate-600'}`}>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold">{date.getDate()}</span>
                  {items.length > 0 && <span className="rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-2 py-0.5 text-[10px] text-fuchsia-200">{items.length}</span>}
                </div>
                <div className="space-y-2">
                  {items.slice(0, 2).map((draft) => (
                    <div key={draft.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-left text-[11px] text-slate-300">
                      <div className="truncate font-semibold text-slate-100">{draft.title}</div>
                      <div className="mt-1 text-slate-400">{formatSlotTime(draft.scheduled_for)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-950/50 p-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-100">Scheduled queue</h3>
              <p className="text-sm text-slate-400">Preview what will publish next.</p>
            </div>
            <button onClick={onRunNow} disabled={busy} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50">Run due posts now</button>
          </div>
          {scheduledDrafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 p-4 text-sm text-slate-400">No scheduled posts yet. Pick an approved image and drop it into a slot.</div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {scheduledDrafts.map((draft) => {
                const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                return (
                  <div key={draft.id} className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="h-20 w-16 overflow-hidden rounded-xl bg-slate-950">
                      {imageSrc ? <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-500">No preview</div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="truncate text-sm font-semibold text-slate-100">{draft.title}</h4>
                        <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{draft.status}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">{draft.caption}</p>
                      <div className="mt-2 text-[11px] text-slate-400">{formatSlotTime(draft.scheduled_for)}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {splitTags(draft.hashtags).slice(0, 4).map((tag) => <span key={tag} className="rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-100">{tag}</span>)}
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
          <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 text-sm font-semibold text-slate-100">Manual Instagram token</div>
            <p className="mb-3 text-xs text-slate-400">If you already have a Meta access token, paste it here instead of using OAuth connect.</p>
            <div className="space-y-2">
              <input value={manualToken} onChange={(event) => setManualToken(event.target.value)} placeholder="Access token" className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <input value={manualAccountLabel} onChange={(event) => setManualAccountLabel(event.target.value)} placeholder="Account label, optional" className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <input value={manualAccountHandle} onChange={(event) => setManualAccountHandle(event.target.value)} placeholder="@username, optional" className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <input value={manualInstagramAccountId} onChange={(event) => setManualInstagramAccountId(event.target.value)} placeholder="Instagram business account ID, recommended" className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <input value={manualPageName} onChange={(event) => setManualPageName(event.target.value)} placeholder="Facebook page name, optional" className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" />
              <button
                onClick={() => onConnectPlatformWithToken('instagram', {
                  access_token: manualToken,
                  account_label: manualAccountLabel || undefined,
                  account_handle: manualAccountHandle || undefined,
                  instagram_account_id: manualInstagramAccountId || undefined,
                  page_name: manualPageName || undefined,
                })}
                disabled={busy || !manualToken.trim()}
                className="w-full rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save token directly
              </button>
            </div>
          </div>
          <div className="space-y-3">
            {platforms.map((platform) => (
              <div key={platform.platform} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold capitalize text-slate-100">{platform.platform}</div>
                    <div className="mt-1 text-xs text-slate-400">{platform.account_handle || platform.message || 'Not connected yet'}</div>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${platform.connected ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border border-slate-700 bg-slate-900 text-slate-300'}`}>{platform.connected ? 'Connected' : 'Offline'}</span>
                </div>
                <div className="mt-3 flex gap-2">
                  {platform.connected ? (
                    <button onClick={() => onDisconnectPlatform(platform.platform)} disabled={busy} className="rounded-2xl border border-red-900 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Disconnect</button>
                  ) : (
                    <button onClick={() => onConnectPlatform(platform.platform)} disabled={busy} className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-2 text-xs font-semibold text-fuchsia-200 transition hover:bg-fuchsia-500/20 disabled:cursor-not-allowed disabled:opacity-50">Connect</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 backdrop-blur">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-100">Schedule approved post</h2>
            <p className="mt-1 text-sm text-slate-400">Choose an approved image, edit the publishing copy, then assign a date and time.</p>
          </div>
          {approvedDrafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 p-4 text-sm text-slate-400">No approved images yet. Approve from the gallery first.</div>
          ) : (
            <div className="space-y-4">
              <label className="block text-sm text-slate-300">
                <span className="mb-2 block font-medium">Approved image</span>
                <select value={selectedDraftId} onChange={(event) => setSelectedDraftId(Number(event.target.value))} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400">
                  {approvedDrafts.map((draft) => <option key={draft.id} value={draft.id}>#{draft.id} · {draft.title}</option>)}
                </select>
              </label>

              {selectedDraft && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex gap-3">
                    <div className="h-24 w-20 overflow-hidden rounded-xl bg-slate-900">
                      {selectedDraft.image_url ? <img src={`${backendOrigin}${selectedDraft.image_url}`} alt={selectedDraft.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-500">No preview</div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-100">{selectedDraft.title}</div>
                      <div className="mt-1 text-xs text-slate-400">Status: {selectedDraft.status}</div>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {splitTags(selectedDraft.hashtags).slice(0, 5).map((tag) => <span key={tag} className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{tag}</span>)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-slate-400">
                    {selectedDraft.public_image_url ? (
                      <span>Public image ready for publishing.</span>
                    ) : selectedDraft.public_image_error ? (
                      <span className="text-amber-300">Public upload missing: {selectedDraft.public_image_error}</span>
                    ) : (
                      <span className="text-amber-300">No public image URL yet. Instagram publishing will fail until upload works.</span>
                    )}
                  </div>
                </div>
              )}

              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Caption</span><textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={5} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Hashtags</span><textarea value={hashtags} onChange={(event) => setHashtags(event.target.value)} rows={3} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
              <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Publish date and time</span><input type="datetime-local" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>

              <div>
                <div className="mb-2 text-sm font-medium text-slate-300">Target platforms</div>
                <div className="flex flex-wrap gap-2">
                  {platforms.map((platform) => {
                    const active = selectedPlatforms.includes(platform.platform)
                    const disabled = !platform.connected
                    return (
                      <button
                        key={platform.platform}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedPlatforms((current) => active ? current.filter((item) => item !== platform.platform) : [...current, platform.platform])}
                        className={`rounded-2xl border px-3 py-2 text-xs font-semibold transition ${active ? 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-100' : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500'} disabled:cursor-not-allowed disabled:opacity-40`}
                      >
                        {platform.platform}
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                onClick={() => selectedDraft && onSchedule(selectedDraft.id, { title, caption, hashtags, scheduled_for: toUtcIso(scheduledFor) || '', target_platforms: selectedPlatforms })}
                disabled={busy || !selectedDraft || !scheduledFor || selectedPlatforms.length === 0 || !connectedInstagram?.connected}
                className="w-full rounded-2xl bg-gradient-to-r from-fuchsia-500 to-indigo-500 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Schedule for publishing
              </button>
              {!connectedInstagram?.connected && <p className="text-xs text-amber-300">Connect Instagram first to enable scheduling.</p>}
            </div>
          )}
        </section>
      </aside>
      </div>
    </div>
  )
}
