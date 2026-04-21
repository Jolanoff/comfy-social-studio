import type { Draft } from '../lib/types'
import { formatTimestamp, truncateText } from '../lib/utils'

export function DraftCard({
  draft,
  backendOrigin,
  busy,
  onApprove,
  onDelete,
  onToggleFavorite,
  onViewDetails,
  onSaveCharacter,
}: {
  draft: Draft
  backendOrigin: string
  busy: boolean
  onApprove: (id: number) => void
  onReject: (id: number) => void
  onDelete: (id: number) => void
  onToggleFavorite: (draft: Draft) => void
  onViewDetails: (draft: Draft) => void
  onSaveCharacter: (draft: Draft) => void
}) {
  const imageSrc = draft.image_url ? `${backendOrigin}${draft.image_url}` : null
  const favorited = Boolean(draft.is_favorite)

  return (
    <article className="group relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-black/20 backdrop-blur">
      <div className="relative aspect-[4/5] overflow-hidden bg-slate-950">
        {imageSrc && !imageSrc.endsWith('mock-image.txt') ? (
          <img src={imageSrc} alt={draft.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-400">
            {draft.generation_mode === 'mock-fallback'
              ? `Generation fell back to placeholder${draft.generation_reason ? `: ${draft.generation_reason}` : '.'}`
              : 'No image preview available yet.'}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent opacity-70" />

        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="rounded-full border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-100">#{draft.id}</span>
          <span className="rounded-full border border-slate-600 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200">{draft.status}</span>
          {favorited && <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">★ Favorite</span>}
        </div>

        <div className="absolute inset-x-3 bottom-3 flex translate-y-2 flex-wrap gap-2 opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          {!draft.requires_review && draft.status !== 'draft' ? (
            <button onClick={() => onReject(draft.id)} disabled={busy} className="pointer-events-auto rounded-xl bg-amber-500/90 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50">Remove from approved</button>
          ) : (
            <button onClick={() => onApprove(draft.id)} disabled={busy} className="pointer-events-auto rounded-xl bg-emerald-500/90 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">Approve</button>
          )}
          <button onClick={() => onDelete(draft.id)} disabled={busy} className="pointer-events-auto rounded-xl bg-red-500/90 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-red-900/30 transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50">Delete</button>
          <button onClick={() => onViewDetails(draft)} className="pointer-events-auto rounded-xl bg-slate-100/90 px-3 py-2 text-xs font-semibold text-slate-900 shadow-lg transition hover:bg-white">View details</button>
        </div>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-100">{draft.title}</h3>
            <p className="mt-1 text-xs text-slate-400">{formatTimestamp(draft.created_at) || 'Recently generated'}</p>
          </div>
          <button onClick={() => onToggleFavorite(draft)} disabled={busy} className={`rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${favorited ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20' : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-500 hover:bg-slate-900'}`}>
            {favorited ? 'Unfavorite' : 'Favorite'}
          </button>
        </div>

        <div className="space-y-2 text-xs text-slate-300">
          <div>
            <div className="mb-1 font-medium text-slate-400">Positive</div>
            <p className="line-clamp-3 leading-5">{truncateText(draft.enhanced_prompt || draft.raw_prompt || draft.caption, 140)}</p>
          </div>
          <div>
            <div className="mb-1 font-medium text-slate-400">Negative</div>
            <p className="line-clamp-2 leading-5 text-slate-400">{truncateText(draft.negative_prompt, 120)}</p>
          </div>
        </div>

        {draft.public_image_error && <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">Cloudinary: {draft.public_image_error}</div>}
        {draft.delivery_error_message && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">Publish error: {draft.delivery_error_message}</div>}
        <button onClick={() => onSaveCharacter(draft)} className="w-full rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20">Save character</button>
      </div>
    </article>
  )
}
