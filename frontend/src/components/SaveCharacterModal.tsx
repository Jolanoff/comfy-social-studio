import { useEffect, useState } from 'react'
import { BaseModal } from './BaseModal'

export function SaveCharacterModal({
  defaultName,
  onSubmit,
  onClose,
}: {
  defaultName: string
  onSubmit: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState(defaultName)

  useEffect(() => {
    setName(defaultName)
  }, [defaultName])

  return (
    <BaseModal title="Save character" description="Give this character a reusable name." onClose={onClose} maxWidth="max-w-md">
      <div className="space-y-4">
        <label className="block text-sm text-slate-300">
          <span className="mb-2 block font-medium">Character name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-sky-400" />
        </label>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900">Cancel</button>
          <button onClick={() => onSubmit(name.trim())} disabled={!name.trim()} className="rounded-2xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50">Save</button>
        </div>
      </div>
    </BaseModal>
  )
}
