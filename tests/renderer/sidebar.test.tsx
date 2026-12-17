import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, test } from 'vitest'
import { Sidebar } from '@renderer/components/Sidebar'
import { useChats } from '@renderer/state/chats'
import { installFakeNobu, summary } from './fake-nobu'

function renderSidebar() {
  return render(
    <MemoryRouter>
      <Sidebar />
    </MemoryRouter>
  )
}

beforeEach(() => {
  useChats.setState({ summaries: [] })
})

describe('Sidebar', () => {
  test('top actions are "New" and "Search", like the reference sidebar', async () => {
    installFakeNobu()
    renderSidebar()
    expect(screen.getByRole('button', { name: 'New' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
  })

  test('no Pinned section without pinned chats', async () => {
    installFakeNobu({ summaries: [summary('a', 1)] })
    renderSidebar()
    await screen.findByText('Chat a')
    expect(screen.queryByText('Pinned')).toBeNull()
  })

  test('Pinned section lists pinned chats; recents are newest first', async () => {
    installFakeNobu({ summaries: [summary('new', 3), summary('pinned', 2, true), summary('old', 1)] })
    renderSidebar()
    const pinned = await screen.findByRole('list', { name: 'Pinned' })
    expect(within(pinned).getByText('Chat pinned')).toBeTruthy()
    const recents = screen.getByRole('list', { name: 'Recents' })
    expect(within(recents).getAllByRole('link').map((a) => a.textContent)).toEqual(['Chat new', 'Chat old'])
  })

  test('deleting asks first and calls the API on confirm', async () => {
    const api = installFakeNobu({ summaries: [summary('a', 1)] })
    const user = userEvent.setup()
    renderSidebar()
    await user.click(await screen.findByRole('button', { name: 'More options for Chat a' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText("Delete chat?")).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.chats.delete).toHaveBeenCalledWith('a'))
  })

  test('cancelling the delete leaves the chat alone', async () => {
    const api = installFakeNobu({ summaries: [summary('a', 1)] })
    const user = userEvent.setup()
    renderSidebar()
    await user.click(await screen.findByRole('button', { name: 'More options for Chat a' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(api.chats.delete).not.toHaveBeenCalled()
  })
})
