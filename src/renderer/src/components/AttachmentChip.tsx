import { AlertTriangle, FileText, X } from 'lucide-react'
import type { Part } from '@shared/types'
import { nobu } from '../lib/api'

export function AttachmentChip({ part, warning, onRemove }: { part: Part; warning?: string; onRemove: () => void }) {
  return (
    <div className="relative flex max-w-56 items-center gap-2 rounded-xl border border-line bg-card p-1.5 pr-7">
      {part.type === 'image' ? (
        <img src={nobu().files.fileUrl(part.path)} alt="" className="size-10 rounded-lg object-cover" />
      ) : (
        <span className="inline-flex size-10 items-center justify-center rounded-lg bg-secondary text-ink-2">
          <FileText size={18} />
        </span>
      )}
      <span className="min-w-0 text-footnote">
        <span className="block truncate text-ink">{part.type === 'file' ? part.name : 'Image'}</span>
        {warning && (
          <span className="flex items-center gap-1 text-caption text-ink-warning">
            <AlertTriangle size={12} className="shrink-0" /> {warning}
          </span>
        )}
      </span>
      <button
        type="button"
        aria-label="Remove attachment"
        onClick={onRemove}
        className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full text-ink-2 hover:bg-ghost-hover hover:text-ink"
      >
        <X size={13} />
      </button>
    </div>
  )
}
