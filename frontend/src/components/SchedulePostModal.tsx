import { BaseModal } from './BaseModal'
import type { Draft, PlatformConnection } from '../lib/types'

type Props = {
  approvedDrafts: Draft[]
  selectedDraftId: number
  setSelectedDraftId: (id: number) => void
  selectedDraft: Draft | null
  backendOrigin: string
  title: string
  setTitle: (value: string) => void
  caption: string
  setCaption: (value: string) => void
  hashtags: string
  setHashtags: (value: string) => void
  scheduledFor: string
  setScheduledFor: (value: string) => void
  selectedPlatforms: string[]
  setSelectedPlatforms: (value: string[]) => void
  platforms: PlatformConnection[]
  busy: boolean
  canSchedule: boolean
  onSchedule: () => void
  onClose: () => void
}

function splitTags(hashtags: string) {
  return hashtags
    .split(/\s+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function SchedulePostModal({
  approvedDrafts,
  selectedDraftId,
  setSelectedDraftId,
  selectedDraft,
  backendOrigin,
  title,
  setTitle,
  caption,
  setCaption,
  hashtags,
  setHashtags,
  scheduledFor,
  setScheduledFor,
  selectedPlatforms,
  setSelectedPlatforms,
  platforms,
  busy,
  canSchedule,
  onSchedule,
  onClose,
}: Props) {
  return (
    <BaseModal
      title="Schedule approved post"
      description="Choose an approved image, adjust the copy, and schedule it from one focused modal."
      onClose={onClose}
      maxWidth="max-w-5xl"
    >
      {approvedDrafts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-4 text-sm text-slate-400">No approved images yet. Approve from the gallery first.</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-4">
            <label className="block text-sm text-slate-300">
            <span className="mb-2 block font-medium">Approved image</span>
            <select value={selectedDraftId} onChange={(event) => setSelectedDraftId(Number(event.target.value))} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400">
              {approvedDrafts.map((draft) => <option key={draft.id} value={draft.id}>#{draft.id} · {draft.title}</option>)}
            </select>
            </label>

            {selectedDraft && (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="overflow-hidden rounded-2xl bg-slate-900">
                  {selectedDraft.image_url ? <img src={`${backendOrigin}${selectedDraft.image_url}`} alt={selectedDraft.title} className="h-72 w-full object-cover" /> : <div className="flex h-72 items-center justify-center text-[10px] text-slate-500">No preview</div>}
                </div>
                <div className="mt-3 min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-100">{selectedDraft.title}</div>
                  <div className="mt-1 text-xs text-slate-400">Status: {selectedDraft.status}</div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {splitTags(selectedDraft.hashtags).slice(0, 5).map((tag) => <span key={tag} className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">{tag}</span>)}
                  </div>
                </div>
              </div>
            )}

            <div className="text-xs text-slate-400">
              {selectedDraft?.public_image_url ? (
                <span>Public image ready for publishing.</span>
              ) : selectedDraft?.public_image_error ? (
                <span className="text-amber-300">Public upload missing: {selectedDraft.public_image_error}</span>
              ) : (
                <span className="text-amber-300">No public image URL yet. Instagram publishing will fail until upload works.</span>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Caption</span><textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={8} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
            <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Hashtags</span><textarea value={hashtags} onChange={(event) => setHashtags(event.target.value)} rows={4} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-fuchsia-400" /></label>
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
              <button onClick={onSchedule} disabled={busy || !canSchedule} className="rounded-2xl bg-gradient-to-r from-fuchsia-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50">Schedule for publishing</button>
            </div>
          </div>
        </div>
      )}
    </BaseModal>
  )
}
