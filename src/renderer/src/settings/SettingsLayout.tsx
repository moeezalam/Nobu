import { ArrowLeft, Boxes, Palette, UserRound } from 'lucide-react'
import { NavLink, Navigate, useNavigate, useParams } from 'react-router'
import { cx } from '../components/ui'
import { AppearancePage } from './AppearancePage'
import { GeneralPage } from './GeneralPage'
import { ModelsPage } from './ModelsPage'

const SECTIONS = [
  { id: 'general', label: 'General', icon: UserRound, page: GeneralPage },
  { id: 'appearance', label: 'Appearance', icon: Palette, page: AppearancePage },
  { id: 'models', label: 'Models', icon: Boxes, page: ModelsPage }
] as const

export function SettingsLayout() {
  const { section } = useParams()
  const navigate = useNavigate()
  const current = SECTIONS.find((s) => s.id === section)
  if (!current) return <Navigate to="/settings/general" replace />
  const Page = current.page
  const rightInset = window.nobu?.app.platform === 'darwin' ? 'pr-3' : 'pr-36'
  const leftInset = window.nobu?.app.platform === 'darwin' ? 'pl-20' : 'pl-2'

  return (
    <div className="flex h-full flex-col bg-surface-1">
      <header className={`drag flex h-10 shrink-0 items-center ${leftInset} ${rightInset}`}>
        <button
          type="button"
          onClick={() => void navigate(-1)}
          className="no-drag inline-flex h-8 items-center gap-1.5 rounded-nobu px-2 text-body text-ink-2 hover:bg-ghost-hover hover:text-ink"
        >
          <ArrowLeft size={16} /> Back
        </button>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Settings" className="w-56 shrink-0 px-3 pt-4">
          <h2 className="px-2 pb-2 text-caption font-medium text-ink-3">Settings</h2>
          <ul className="flex flex-col gap-px">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <NavLink
                  to={`/settings/${id}`}
                  className={({ isActive }) =>
                    cx('flex h-8 items-center gap-2 rounded-nobu px-2 text-body text-ink', isActive ? 'bg-ghost-selected font-medium' : 'hover:bg-ghost-hover')
                  }
                >
                  <Icon size={16} className="text-ink-2" /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-2xl px-8 pb-16 pt-4">
            <Page />
          </div>
        </div>
      </div>
    </div>
  )
}
