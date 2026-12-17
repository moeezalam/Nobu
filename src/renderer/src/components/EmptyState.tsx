import { useSettings } from '../state/settings'
import { NobuMark } from './NobuMark'

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  const profile = useSettings((s) => s.settings?.profile)
  const name = profile?.callName.trim() || profile?.fullName.trim().split(/\s+/)[0] || ''
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 pb-[12vh]">
      <h1 className="mb-8 flex items-center gap-3 font-voice text-display font-normal text-ink">
        <NobuMark size={30} />
        {greeting(new Date().getHours())}
        {name ? `, ${name}` : ''}
      </h1>
      <div className="w-full max-w-2xl">{children}</div>
    </div>
  )
}
