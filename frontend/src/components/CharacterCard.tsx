import type { SavedCharacter } from '../lib/types'
import { formatTimestamp, truncateText } from '../lib/utils'

export function CharacterCard({
  character,
  backendOrigin,
  onUse,
  onDelete,
  onUploadImage,
}: {
  character: SavedCharacter
  backendOrigin: string
  onUse: (character: SavedCharacter) => void
  onDelete: (id: number) => void
  onUploadImage: (characterId: number, file: File) => void
}) {
  const imageSrc = character.preview_image_url ? `${backendOrigin}${character.preview_image_url}` : null

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80 shadow-2xl shadow-black/20 backdrop-blur">
      <div className="relative aspect-[4/5] overflow-hidden bg-slate-950">
        {imageSrc ? <img src={imageSrc} alt={character.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-400">No preview image yet.</div>}
      </div>
      <div className="space-y-3 px-4 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{character.name}</h3>
          <p className="mt-1 text-xs text-slate-400">{formatTimestamp(character.updated_at) || 'Saved recently'}</p>
        </div>
        <p className="text-xs leading-5 text-slate-300">{truncateText(character.positive_prompt, 180)}</p>
        {character.notes && <p className="text-xs text-slate-400">{truncateText(character.notes, 120)}</p>}
        <label className="block rounded-2xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-center text-xs font-semibold text-slate-200 transition hover:border-sky-500/40 hover:text-sky-200">
          Upload image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onUploadImage(character.id, file)
              e.currentTarget.value = ''
            }}
          />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button onClick={() => onUse(character)} className="rounded-2xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400">Use prompt</button>
          <button onClick={() => onDelete(character.id)} className="rounded-2xl border border-red-900 bg-red-950/40 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-950/60">Delete</button>
        </div>
      </div>
    </article>
  )
}
