import { BaseModal } from './BaseModal'
import type { Draft, PlatformConnection } from '../lib/types'

type Props = {
  availableDrafts: Draft[]
  selectedDraftIds: number[]
  setSelectedDraftIds: (ids: number[]) => void
  selectedDrafts: Draft[]
  existingImageDraft?: Draft | null
  backendOrigin: string
  title: string
  setTitle: (value: string) => void
  caption: string
  setCaption: (value: string) => void
  hashtags: string
  setHashtags: (value: string) => void
  quoteTweetUrl: string
  setQuoteTweetUrl: (value: string) => void
  scheduledFor: string
  setScheduledFor: (value: string) => void
  minDateTime: string
  selectedPlatforms: string[]
  setSelectedPlatforms: (value: string[]) => void
  platforms: PlatformConnection[]
  busy: boolean
  canSchedule: boolean
  onSchedule: () => void
  onOpenUpload: () => void
  onClose: () => void
  submitLabel?: string
  description?: string
}

function splitTags(hashtags: string) {
  return hashtags
    .split(/\s+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function SchedulePostModal({
  availableDrafts,
  selectedDraftIds,
  setSelectedDraftIds,
  selectedDrafts,
  existingImageDraft,
  backendOrigin,
  title,
  setTitle,
  caption,
  setCaption,
  hashtags,
  setHashtags,
  quoteTweetUrl,
  setQuoteTweetUrl,
  scheduledFor,
  setScheduledFor,
  minDateTime,
  selectedPlatforms,
  setSelectedPlatforms,
  platforms,
  busy,
  canSchedule,
  onSchedule,
  onOpenUpload,
  onClose,
  submitLabel = 'Schedule post',
  description = 'Write the post, choose platforms, and optionally attach images. Instagram needs at least one image, X does not.',
}: Props) {
  const leadDraft = selectedDrafts[0] || existingImageDraft || null
  const connectedPlatforms = platforms.filter((platform) => platform.connected)

  function toggleDraft(id: number) {
    if (selectedDraftIds.includes(id)) {
      setSelectedDraftIds(selectedDraftIds.filter((item) => item !== id))
      return
    }
    if (selectedDraftIds.length >= 4) return
    setSelectedDraftIds([...selectedDraftIds, id])
  }

  return (
    <BaseModal
      title="Schedule post"
      description={description}
      onClose={onClose}
      maxWidth="max-w-6xl"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
        <div className="min-h-0 space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-300">Optional images</div>
                <div className="mt-1 text-xs text-slate-500">Select from generated or uploaded gallery items. Leave empty for text-only X posts.</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-xs text-slate-500">{selectedDraftIds.length}/4 selected</div>
                <button onClick={onOpenUpload} type="button" className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20">Upload image</button>
              </div>
            </div>
            <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
              {availableDrafts.map((draft) => {
                const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
                const active = selectedDraftIds.includes(draft.id)
                return (
                  <button
                    key={draft.id}
                    type="button"
                    onClick={() => toggleDraft(draft.id)}
                    className={`overflow-hidden rounded-2xl border text-left transition ${active ? 'border-fuchsia-500 bg-fuchsia-500/10' : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'}`}
                  >
                    <div className="relative aspect-[4/5] bg-slate-900">
                      {imageSrc ? <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center px-3 text-xs text-slate-500">No image</div>}
                      <div className="absolute left-2 top-2 rounded-full border border-slate-700 bg-slate-950/80 px-2 py-1 text-[10px] font-semibold text-slate-200">#{draft.id}</div>
                      {active && <div className="absolute right-2 top-2 rounded-full bg-fuchsia-500 px-2 py-1 text-[10px] font-semibold text-white">Selected</div>}
                    </div>
                    <div className="space-y-2 p-3">
                      <div className="truncate text-sm font-semibold text-slate-100">{draft.title}</div>
                      <div className="flex flex-wrap gap-1">
                        {splitTags(draft.hashtags).slice(0, 3).map((tag) => <span key={tag} className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{tag}</span>)}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4">
            {leadDraft && (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-sm font-semibold text-slate-100">Lead image</div>
                <div className="mt-2 text-xs text-slate-400">The first selected image anchors the post metadata. You can fully edit text, time, platforms, and swap or add images here.</div>
                <div className="mt-3 text-xs text-slate-400">Instagram needs at least one selected image. X can post text only.</div>
              </div>
            )}

            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Caption</span><textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={6} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Hashtags</span><textarea value={hashtags} onChange={(event) => setHashtags(event.target.value)} rows={4} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Quote X post URL</span><input value={quoteTweetUrl} onChange={(event) => setQuoteTweetUrl(event.target.value)} placeholder="https://x.com/official/status/123..." className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /><span className="mt-2 block text-xs text-slate-500">Optional. For X posts, Comfy will quote this official post when publishing.</span></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Publish date and time</span><input type="datetime-local" min={minDateTime} value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>

            <div>
              <div className="mb-2 text-sm font-medium text-slate-300">Target platforms</div>
              <div className="flex flex-wrap gap-2">
                {connectedPlatforms.map((platform) => {
                  const active = selectedPlatforms.includes(platform.platform)
                  const disabled = !platform.connected
                  return (
                    <button
                      key={platform.platform}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedPlatforms(active ? selectedPlatforms.filter((item) => item !== platform.platform) : [...selectedPlatforms, platform.platform])}
                      className={`rounded-2xl border px-3 py-2 text-xs font-semibold transition ${active ? 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-100' : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500'} disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      {platform.platform}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">Cancel</button>
              <button onClick={onSchedule} disabled={busy || !canSchedule} className="rounded-2xl bg-gradient-to-r from-fuchsia-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50">{submitLabel}</button>
            </div>
        </div>
      </div>
    </BaseModal>
  )
}
