import { BaseModal } from './BaseModal'

export function ConfirmModal({
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  onConfirm,
  onClose,
}: {
  title: string
  description: string
  confirmLabel?: string
  tone?: 'danger' | 'neutral'
  onConfirm: () => void
  onClose: () => void
}) {
  const buttonClass =
    tone === 'danger'
      ? 'border-red-900 bg-red-950/40 text-red-200 hover:bg-red-950/60'
      : 'border-sky-500/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'

  return (
    <BaseModal title={title} description={description} onClose={onClose} maxWidth="max-w-md">
      <div className="flex justify-end gap-3">
        <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">
          Cancel
        </button>
        <button onClick={onConfirm} className={`rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${buttonClass}`}>
          {confirmLabel}
        </button>
      </div>
    </BaseModal>
  )
}
