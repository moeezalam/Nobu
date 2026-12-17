/** Nobu's own mark: three stacked rounded bars, offset like a small stack of notes. */
export function NobuMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={className}>
      <rect x="2" y="3" width="12" height="3.4" rx="1.7" fill="var(--nobu-clay)" />
      <rect x="4" y="8.3" width="14" height="3.4" rx="1.7" fill="var(--nobu-clay)" />
      <rect x="2" y="13.6" width="9" height="3.4" rx="1.7" fill="var(--nobu-clay)" />
    </svg>
  )
}
