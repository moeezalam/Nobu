import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { ChatView, type ComposerSlotProps } from './components/ChatView'
import { Composer } from './components/Composer'
import { EmptyState } from './components/EmptyState'
import { MainHeader } from './components/MainHeader'
import { SettingsLayout } from './settings/SettingsLayout'

const composer = (props: ComposerSlotProps) => <Composer {...props} />

function NewChatPage() {
  const navigate = useNavigate()
  return (
    <>
      <MainHeader />
      <EmptyState>{composer({ chat: null, parentId: null, busy: false, onSent: (id) => void navigate(`/chat/${id}`) })}</EmptyState>
    </>
  )
}

function ChatPage() {
  const { id } = useParams()
  return <ChatView key={id} chatId={id!} composer={composer} />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<NewChatPage />} />
      <Route path="/chat/:id" element={<ChatPage />} />
      <Route path="/settings/:section" element={<SettingsLayout />} />
      <Route path="/settings" element={<Navigate to="/settings/general" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
