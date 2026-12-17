import { ChevronDown, NotebookPen, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { Dialog, DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Chat } from '@shared/types'
import { useChats } from '../state/chats'
import { Button, ConfirmDialog, MenuContent, MenuItem } from './ui'

export function ChatHeader({ chat, onChanged }: { chat: Chat; onChanged: () => void }) {
  const rename = useChats((s) => s.rename)
  const togglePin = useChats((s) => s.togglePin)
  const remove = useChats((s) => s.remove)
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(chat.title)
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const [instructions, setInstructions] = useState(chat.instructions)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const commitRename = () => {
    setRenaming(false)
    if (title.trim() && title.trim() !== chat.title) void rename(chat.id, title.trim()).then(onChanged)
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      {renaming ? (
        <input
          aria-label="Chat title"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            if (e.key === 'Escape') setRenaming(false)
          }}
          className="h-7 w-72 rounded-md border border-line bg-surface-1 px-2 text-body text-ink outline-none focus:border-accent"
        />
      ) : (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="flex h-7 min-w-0 items-center gap-1 rounded-md px-2 text-body font-medium text-ink hover:bg-ghost-hover data-[state=open]:bg-ghost-hover"
            >
              <span className="truncate">{chat.title}</span>
              <ChevronDown size={14} className="shrink-0 text-ink-2" />
            </button>
          </DropdownMenu.Trigger>
          <MenuContent align="start">
            <MenuItem
              onSelect={() => {
                setTitle(chat.title)
                setRenaming(true)
              }}
            >
              <Pencil size={15} /> Rename
            </MenuItem>
            <MenuItem onSelect={() => void togglePin(chat.id).then(onChanged)}>
              {chat.pinned ? <PinOff size={15} /> : <Pin size={15} />} {chat.pinned ? 'Unpin' : 'Pin'}
            </MenuItem>
            <MenuItem
              onSelect={() => {
                setInstructions(chat.instructions)
                setInstructionsOpen(true)
              }}
            >
              <NotebookPen size={15} /> Chat instructions
            </MenuItem>
            <MenuItem danger onSelect={() => setConfirmDelete(true)}>
              <Trash2 size={15} /> Delete
            </MenuItem>
          </MenuContent>
        </DropdownMenu.Root>
      )}
      {chat.instructions.trim() && (
        <button
          type="button"
          onClick={() => {
            setInstructions(chat.instructions)
            setInstructionsOpen(true)
          }}
          className="shrink-0 rounded-full border border-line px-2 py-0.5 text-caption text-ink-2 hover:bg-ghost-hover"
        >
          Instructions
        </button>
      )}

      <Dialog.Root open={instructionsOpen} onOpenChange={setInstructionsOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(34rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-popover p-5 shadow-popover">
            <Dialog.Title className="text-heading font-semibold text-ink">Chat instructions</Dialog.Title>
            <Dialog.Description className="mt-1 text-body text-ink-2">
              Nobu follows these in this chat only, on top of your personal instructions.
            </Dialog.Description>
            <textarea
              aria-label="Chat instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={8}
              placeholder="e.g. Answer in French. Keep replies under 100 words."
              className="mt-3 w-full resize-y rounded-nobu border border-line bg-surface-1 p-3 text-body text-ink outline-none focus:border-accent"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button>Cancel</Button>
              </Dialog.Close>
              <Button
                variant="primary"
                onClick={() => {
                  setInstructionsOpen(false)
                  void window.nobu.chats.update(chat.id, { instructions }).then(onChanged)
                }}
              >
                Save
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete chat?"
        description={`"${chat.title}" will be deleted. This can't be undone.`}
        confirmLabel="Delete"
        onConfirm={() => void remove(chat.id).then(() => navigate('/'))}
      />
    </div>
  )
}
