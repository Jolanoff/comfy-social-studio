import { BaseModal } from './BaseModal'

export function UploadImageModal({
  title,
  setTitle,
  caption,
  setCaption,
  hashtags,
  setHashtags,
  platforms,
  setPlatforms,
  selectedFile,
  setSelectedFile,
  busy,
  onClose,
  onSubmit,
}: {
  title: string
  setTitle: (value: string) => void
  caption: string
  setCaption: (value: string) => void
  hashtags: string
  setHashtags: (value: string) => void
  platforms: string[]
  setPlatforms: (value: string[]) => void
  selectedFile: File | null
  setSelectedFile: (file: File | null) => void
  busy: boolean
  onClose: () => void
  onSubmit: () => void
}) {
  return (
    <BaseModal title="Upload image to gallery" description="Add your own image into the gallery and treat it like a normal draft." onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-4">
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Image file</span><input type="file" accept="image/*" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Caption / tweet text</span><textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={5} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <label className="block text-sm text-slate-300"><span className="mb-2 block font-medium">Hashtags</span><textarea value={hashtags} onChange={(event) => setHashtags(event.target.value)} rows={3} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100" /></label>
        <div>
          <div className="mb-2 text-sm font-medium text-slate-300">Default platforms</div>
          <div className="flex flex-wrap gap-2">
            {['instagram', 'x'].map((platform) => {
              const active = platforms.includes(platform)
              return (
                <button key={platform} type="button" onClick={() => setPlatforms(active ? platforms.filter((item) => item !== platform) : [...platforms, platform])} className={`rounded-2xl border px-3 py-2 text-xs font-semibold transition ${active ? 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-100' : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500'}`}>
                  {platform}
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200">Cancel</button>
          <button onClick={onSubmit} disabled={busy || !selectedFile || !title.trim()} className="rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Upload image</button>
        </div>
      </div>
    </BaseModal>
  )
}
