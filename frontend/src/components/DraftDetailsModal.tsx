import { useState } from 'react'
import type { Draft } from '../lib/types'
import { formatTimestamp } from '../lib/utils'

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1)

  return (
    <div className="fixed inset-0 z-[60] bg-black/90 p-4" onMouseDown={onClose}>
      <div className="flex min-h-full flex-col" onMouseDown={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex gap-2">
            <button onClick={() => setZoom((value) => Math.max(1, value - 0.25))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200">- Zoom</button>
            <button onClick={() => setZoom((value) => Math.min(4, value + 0.25))} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200">+ Zoom</button>
            <button onClick={() => setZoom(1)} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200">Reset</button>
          </div>
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200">Close</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-3xl border border-slate-800 bg-slate-950/70 p-4">
          <div className="flex min-h-full min-w-full items-start justify-start">
            <img src={src} alt={alt} className="max-w-none rounded-2xl object-contain" style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function DraftDetailsModal({
  draft,
  backendOrigin,
  busy,
  onClose,
  onApprove,
  onReject,
  onToggleFavorite,
  onSaveCharacter,
  onDelete,
}: {
  draft: Draft
  backendOrigin: string
  busy: boolean
  onClose: () => void
  onApprove: (id: number) => void
  onReject: (id: number) => void
  onToggleFavorite: (draft: Draft) => void
  onSaveCharacter: (draft: Draft) => void
  onDelete: (id: number) => void
}) {
  const [showLightbox, setShowLightbox] = useState(false)
  const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/85 p-4 backdrop-blur-sm" onMouseDown={onClose}>
        <div className="flex min-h-full items-center justify-center">
          <div className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/40" onMouseDown={(event) => event.stopPropagation()}>
            <button onClick={onClose} className="absolute right-4 top-4 z-10 rounded-full border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">Close</button>
            <div className="grid max-h-[92vh] min-h-0 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
              <div className="min-h-0 overflow-auto bg-slate-950 p-4 lg:p-6">
                {imageSrc ? (
                  <button type="button" onClick={() => setShowLightbox(true)} className="block w-full rounded-2xl text-left">
                    <img src={imageSrc} alt={draft.title} className="max-h-[78vh] w-full rounded-2xl object-contain" />
                    <div className="mt-3 text-xs text-slate-400">Click image to open full resolution and zoom.</div>
                  </button>
                ) : (
                  <div className="flex h-full min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 text-sm text-slate-400">No image available.</div>
                )}
              </div>
              <div className="min-h-0 overflow-y-auto space-y-5 p-5 lg:p-6">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Draft #{draft.id}</div>
                  <h3 className="text-xl font-semibold text-slate-100">{draft.title}</h3>
                  <p className="mt-2 text-sm text-slate-400">{formatTimestamp(draft.created_at) || 'Recently generated'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-indigo-400/40 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">{draft.status}</span>
                  {draft.target_platforms.map((platform) => <span key={platform} className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-medium text-fuchsia-200">{platform}</span>)}
                  {draft.is_favorite && <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">Favorite</span>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {draft.requires_review || draft.status === 'draft' ? (
                    <button onClick={() => onApprove(draft.id)} disabled={busy} className="rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">Approve</button>
                  ) : (
                    <button onClick={() => onReject(draft.id)} disabled={busy} className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50">Remove from approved</button>
                  )}
                  <button onClick={() => onToggleFavorite(draft)} disabled={busy} className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50">{draft.is_favorite ? 'Unfavorite' : 'Favorite'}</button>
                  <button onClick={() => onSaveCharacter(draft)} className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20">Save character</button>
                  <button onClick={() => onDelete(draft.id)} disabled={busy} className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-50">Delete</button>
                </div>
                <div className="space-y-4 text-sm">
                  {draft.public_image_error && <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">Cloudinary error: {draft.public_image_error}</div>}
                  {draft.delivery_error_message && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">Publish error: {draft.delivery_error_message}</div>}
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Positive prompt</div>
                    <p className="whitespace-pre-wrap leading-6 text-slate-200">{draft.enhanced_prompt || draft.raw_prompt || '—'}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Negative prompt</div>
                    <p className="whitespace-pre-wrap leading-6 text-slate-300">{draft.negative_prompt || '—'}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {showLightbox && imageSrc && <ImageLightbox src={imageSrc} alt={draft.title} onClose={() => setShowLightbox(false)} />}
    </>
  )
}
