import { useEffect } from 'react'
import { HashRouter, useLocation, useNavigate } from 'react-router'
import { SearchDialog } from './components/SearchDialog'
import { Sidebar } from './components/Sidebar'
import { AppRoutes } from './routes'
import { useChats } from './state/chats'
import { useLayout } from './state/layout'
import { useSettings } from './state/settings'
import { useStream } from './state/stream'

function useShortcuts(): void {
  const navigate = useNavigate()
  const toggleSidebar = useLayout((s) => s.toggleSidebar)
  const setSearchOpen = useLayout((s) => s.setSearchOpen)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = window.nobu?.app.platform === 'darwin' ? e.metaKey : e.ctrlKey
      if (!mod || e.altKey) return
      const key = e.key.toLowerCase()
      if (key === 'n' && !e.shiftKey) {
        e.preventDefault()
        void navigate('/')
      } else if (key === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      } else if (key === 'b') {
        e.preventDefault()
        toggleSidebar()
      } else if (key === ',') {
        e.preventDefault()
        void navigate('/settings/general')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, toggleSidebar, setSearchOpen])
}

function Shell() {
  const sidebarOpen = useLayout((s) => s.sidebarOpen)
  const inSettings = useLocation().pathname.startsWith('/settings')
  useShortcuts()
  return (
    <div className="flex h-full bg-surface-1 text-ink">
      {sidebarOpen && !inSettings && <Sidebar />}
      <main className="flex min-w-0 flex-1 flex-col">
        <AppRoutes />
      </main>
      <SearchDialog />
    </div>
  )
}

export function App(): React.JSX.Element | null {
  const settings = useSettings((s) => s.settings)
  const load = useSettings((s) => s.load)
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const detach = useStream.getState().attach()
    // A finished reply or a new title changes the chat list order/titles.
    const unsubscribe = useStream.subscribe((s, prev) => {
      if (s.version !== prev.version) void useChats.getState().refresh()
    })
    return () => {
      detach()
      unsubscribe()
    }
  }, [])
  if (!settings) return null
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  )
}
