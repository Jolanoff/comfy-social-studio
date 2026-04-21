import type { ReactNode } from 'react'

export function BaseModal({
  title,
  description,
  children,
  onClose,
  maxWidth = 'max-w-lg',
}: {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  maxWidth?: string
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={`relative flex max-h-[90vh] w-full flex-col ${maxWidth} overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/40`}>
        <div onMouseDown={(event) => event.stopPropagation()}>
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900"
        >
          Close
        </button>
        <div className="border-b border-slate-800 px-6 py-5">
          <h3 className="text-xl font-semibold text-slate-100">{title}</h3>
          {description && <p className="mt-2 text-sm text-slate-400">{description}</p>}
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        </div>
      </div>
    </div>
  )
}
