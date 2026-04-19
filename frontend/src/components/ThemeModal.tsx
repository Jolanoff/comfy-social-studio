import { useState } from 'react'
import { BaseModal } from './BaseModal'

export function ThemeModal({
  onSubmit,
  onClose,
}: {
  onSubmit: (payload: { label: string; prompt: string }) => void
  onClose: () => void
}) {
  const [label, setLabel] = useState('')
  const [prompt, setPrompt] = useState('')

  return (
    <BaseModal title="Import theme" description="Add a reusable theme preset for prompt enhancement." onClose={onClose}>
      <div className="space-y-4">
        <label className="block text-sm text-slate-300">
          <span className="mb-2 block font-medium">Theme name</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" />
        </label>
        <label className="block text-sm text-slate-300">
          <span className="mb-2 block font-medium">Theme prompt</span>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={6} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" />
        </label>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">Cancel</button>
          <button onClick={() => onSubmit({ label: label.trim(), prompt: prompt.trim() })} disabled={!label.trim() || !prompt.trim()} className="rounded-2xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50">Save theme</button>
        </div>
      </div>
    </BaseModal>
  )
}
