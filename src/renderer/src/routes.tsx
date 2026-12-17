import { Navigate, Route, Routes, useParams } from 'react-router'
import { MainHeader } from './components/MainHeader'

// Placeholders replaced in later tasks (chat view: Task 9, settings: Task 11).
function NewChatPage() {
  return (
    <>
      <MainHeader />
      <div className="flex flex-1 items-center justify-center text-ink-3">New chat</div>
    </>
  )
}

function ChatPage() {
  const { id } = useParams()
  return (
    <>
      <MainHeader />
      <div className="flex flex-1 items-center justify-center text-ink-3">Chat {id}</div>
    </>
  )
}

function SettingsPage() {
  const { section } = useParams()
  return <div className="flex flex-1 items-center justify-center text-ink-3">Settings: {section}</div>
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<NewChatPage />} />
      <Route path="/chat/:id" element={<ChatPage />} />
      <Route path="/settings/:section" element={<SettingsPage />} />
      <Route path="/settings" element={<Navigate to="/settings/general" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
