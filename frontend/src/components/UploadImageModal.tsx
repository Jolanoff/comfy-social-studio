import { BaseModal } from './BaseModal'

export function UploadImageModal({
  selectedFile,
  setSelectedFile,
  busy,
  onClose,
  onSubmit,
}: {
  selectedFile: File | null
  setSelectedFile: (file: File | null) => void
  busy: boolean
  onClose: () => void
  onSubmit: () => void
}) {
  return (
    <BaseModal title="Upload image to gallery" description="Add your own image into the shared gallery. You can write the post later when scheduling." onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-4">
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Image file</span><input type="file" accept="image/*" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200">Cancel</button>
          <button onClick={onSubmit} disabled={busy || !selectedFile} className="rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Upload image</button>
        </div>
      </div>
    </BaseModal>
  )
}
