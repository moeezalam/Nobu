import { PanelLeft, SquarePen } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useLayout } from '../state/layout'
import { IconButton } from './ui'

/** 40px draggable strip at the top of the main pane; shows sidebar controls when the sidebar is closed. */
export function MainHeader({ children }: { children?: ReactNode }) {
  const sidebarOpen = useLayout((s) => s.sidebarOpen)
  const toggleSidebar = useLayout((s) => s.toggleSidebar)
  const navigate = useNavigate()
  const platform = window.nobu?.app.platform
  const leftInset = !sidebarOpen && platform === 'darwin' ? 'pl-20' : 'pl-2'
  // Windows/Linux draw native window buttons over the top-right corner.
  const rightInset = platform === 'darwin' ? 'pr-3' : 'pr-36'

  return (
    <header className={`drag flex h-10 shrink-0 items-center gap-1 ${leftInset} ${rightInset}`}>
      {!sidebarOpen && (
        <>
          <IconButton label="Open sidebar (Ctrl+B)" onClick={toggleSidebar}>
            <PanelLeft size={18} />
          </IconButton>
          <IconButton label="New chat (Ctrl+N)" onClick={() => void navigate('/')}>
            <SquarePen size={17} />
          </IconButton>
        </>
      )}
      <div className="no-drag flex min-w-0 flex-1 items-center justify-center">{children}</div>
    </header>
  )
}
