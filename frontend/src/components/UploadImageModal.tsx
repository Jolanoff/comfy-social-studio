import { useEffect, useMemo, useRef } from 'react'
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
  const inputRef = useRef<HTMLInputElement | null>(null)
  const previewUrl = useMemo(() => selectedFile ? URL.createObjectURL(selectedFile) : null, [selectedFile])
  const isImage = selectedFile?.type.startsWith('image/') ?? false

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])
  const tooLarge = selectedFile ? selectedFile.size > 20 * 1024 * 1024 : false

  function closeAndReset() {
    setSelectedFile(null)
    onClose()
  }

  function chooseFile(file: File | null) {
    if (!file) {
      setSelectedFile(null)
      return
    }
    setSelectedFile(file.type.startsWith('image/') ? file : null)
  }

  return (
    <BaseModal title="Upload image to gallery" description="Add your own image into the approved gallery so it can be picked immediately while scheduling." onClose={closeAndReset} maxWidth="max-w-2xl">
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            chooseFile(event.dataTransfer.files?.[0] || null)
          }}
          className="flex min-h-56 w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center transition hover:border-sky-500/50 hover:bg-slate-900"
        >
          {previewUrl && isImage ? (
            <img src={previewUrl} alt="Upload preview" className="max-h-72 rounded-2xl object-contain" />
          ) : (
            <div>
              <div className="text-sm font-semibold text-slate-100">Drop an image here or click to browse</div>
              <div className="mt-2 text-xs text-slate-500">PNG, JPG, WEBP, or GIF. Max 20MB.</div>
            </div>
          )}
        </button>
        <input ref={inputRef} type="file" accept="image/*" onChange={(event) => chooseFile(event.target.files?.[0] || null)} className="sr-only" />

        {selectedFile && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm">
            <div className="min-w-0">
              <div className="truncate font-medium text-slate-200">{selectedFile.name}</div>
              <div className="mt-1 text-xs text-slate-500">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</div>
            </div>
            <button type="button" onClick={() => setSelectedFile(null)} className="rounded-2xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500">Remove</button>
          </div>
        )}
        {selectedFile && !isImage && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">Please choose an image file.</div>}
        {tooLarge && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">This image is over 20MB. Choose a smaller file.</div>}

        <div className="flex justify-end gap-3">
          <button onClick={closeAndReset} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">Cancel</button>
          <button onClick={onSubmit} disabled={busy || !selectedFile || !isImage || tooLarge} className="rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Uploading…' : 'Upload image'}</button>
        </div>
      </div>
    </BaseModal>
  )
}
