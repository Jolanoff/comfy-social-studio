import { BaseModal } from './BaseModal'

export function ComposeXPostModal({
  title,
  setTitle,
  caption,
  setCaption,
  selectedDraftId,
  setSelectedDraftId,
  drafts,
  scheduledFor,
  setScheduledFor,
  busy,
  onClose,
  onSubmit,
}: {
  title: string
  setTitle: (value: string) => void
  caption: string
  setCaption: (value: string) => void
  selectedDraftId: number | null
  setSelectedDraftId: (value: number | null) => void
  drafts: Array<{ id: number; title: string }>
  scheduledFor: string
  setScheduledFor: (value: string) => void
  busy: boolean
  onClose: () => void
  onSubmit: () => void
}) {
  return (
    <BaseModal title="Compose X post" description="Write tweet text directly from the dashboard, with or without an image." onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-4">
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Tweet text</span><textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={6} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <label className="block text-sm text-slate-300">
          <span className="mb-2 block font-medium">Optional image from gallery</span>
          <select value={selectedDraftId ?? ''} onChange={(event) => setSelectedDraftId(event.target.value ? Number(event.target.value) : null)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100">
            <option value="">Text only</option>
            {drafts.map((draft) => <option key={draft.id} value={draft.id}>#{draft.id} {draft.title}</option>)}
          </select>
        </label>
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Schedule</span><input type="datetime-local" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200">Cancel</button>
          <button onClick={onSubmit} disabled={busy || !caption.trim()} className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Schedule X post</button>
        </div>
      </div>
    </BaseModal>
  )
}
