// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { __resetPanelBusForTests, panelBus } from '../src/content/panelBus'
import {
  NOTE_KEY_PREFIX,
  SETTINGS_KEY,
  __resetStorageStateForTests,
} from '../src/services/notesStorage'
import type { Note } from '../src/types/note'
import { installFakeChrome } from './helpers/fakeChrome'

function storedNotes(data: Record<string, unknown>): Note[] {
  return Object.entries(data)
    .filter(([key]) => key.startsWith(NOTE_KEY_PREFIX))
    .map(([, value]) => value as Note)
}

describe('Keep Notes panel', () => {
  beforeEach(() => {
    __resetStorageStateForTests()
    __resetPanelBusForTests()
  })

  afterEach(() => {
    __resetStorageStateForTests()
    vi.unstubAllGlobals()
  })

  it('creates, edits, searches, reopens, and deletes notes', async () => {
    const fake = installFakeChrome()
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)

    expect(await screen.findByText('No notes yet')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'New note' }))

    const content = await screen.findByRole('textbox', { name: 'Note content' })
    expect(content).toBeTruthy()

    await user.click(content)
    await user.type(content, 'My first note{enter}Body text about Chrome extensions')
    expect(content.textContent).toContain('Chrome extensions')

    const title = screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement
    await waitFor(() => expect(title.value).toBe('My first note'))

    await user.click(title)
    await user.clear(title)
    await user.type(title, 'Project ideas')
    await user.click(content)
    await waitFor(() => expect(title.value).toBe('Project ideas'))

    await waitFor(
      () => {
        const notes = storedNotes(fake.data)
        expect(notes).toHaveLength(1)
        expect(notes[0].title).toBe('Project ideas')
        expect(notes[0].content).toContain('Body text')
      },
      { timeout: 2500 }
    )

    await user.click(screen.getByRole('button', { name: 'Show notes list' }))
    expect(screen.getByText('Project ideas')).toBeTruthy()
    expect(screen.getByText(/Body text about Chrome extensions/)).toBeTruthy()

    const search = screen.getByRole('searchbox', { name: 'Search notes' })
    await user.type(search, 'chrome')
    expect(screen.getByText('Project ideas')).toBeTruthy()

    await user.clear(search)
    await user.type(search, 'zzz-no-match')
    expect(screen.getByText(/No notes match/)).toBeTruthy()

    await user.click(screen.getByText('Clear search'))
    await user.click(screen.getByText('Project ideas'))

    const reopenedContent = await screen.findByRole('textbox', { name: 'Note content' })
    expect(reopenedContent.textContent).toContain('Body text')

    await user.click(screen.getByRole('button', { name: 'Show notes list' }))
    await user.click(screen.getByRole('button', { name: 'Note actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete note' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.getByText('No notes yet')).toBeTruthy())
    expect(storedNotes(fake.data)).toHaveLength(0)
  })

  it('shows resize handles and hides them while minimized', async () => {
    installFakeChrome()
    const user = userEvent.setup()
    const { container } = render(<App getPageSelection={() => ({ text: '' })} />)

    await screen.findByText('No notes yet')
    expect(container.querySelectorAll('.keep-notes-resize-handle')).toHaveLength(8)

    await user.click(screen.getByRole('button', { name: 'Minimize Keep Notes' }))
    await waitFor(() =>
      expect(container.querySelectorAll('.keep-notes-resize-handle')).toHaveLength(0)
    )

    await user.click(screen.getByRole('button', { name: 'Expand Keep Notes' }))
    await waitFor(() =>
      expect(container.querySelectorAll('.keep-notes-resize-handle')).toHaveLength(8)
    )
  })

  it('collapses to a chat-head bubble that expands on click but not after a drag', async () => {
    installFakeChrome()
    const user = userEvent.setup()
    render(<App getPageSelection={() => ({ text: '' })} />)

    await screen.findByText('No notes yet')
    await user.click(screen.getByRole('button', { name: 'Minimize Keep Notes' }))

    const bubble = await screen.findByRole('button', { name: 'Expand Keep Notes' })
    expect(screen.queryByText('Keep Notes')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close Keep Notes' })).toBeNull()
    expect(screen.queryByText('No notes yet')).toBeNull()

    fireEvent.pointerDown(bubble, { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(bubble, { pointerId: 1, clientX: 160, clientY: 140 })
    fireEvent.pointerUp(bubble, { pointerId: 1, clientX: 160, clientY: 140 })
    fireEvent.click(bubble)
    expect(screen.getByRole('button', { name: 'Expand Keep Notes' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Expand Keep Notes' }))
    expect(await screen.findByText('No notes yet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Minimize Keep Notes' })).toBeTruthy()
  })

  it('restores saved notes and the selected note on reopen', async () => {
    const fake = installFakeChrome()
    const now = Date.now()
    const existing: Note = {
      id: 'existing-note',
      title: 'Saved title',
      customTitle: true,
      content: 'Saved note content that survives a remount.',
      createdAt: now - 1000,
      updatedAt: now - 500,
    }

    fake.data[`${NOTE_KEY_PREFIX}existing-note`] = existing
    fake.data[SETTINGS_KEY] = {
      theme: 'light',
      panelPosition: { x: 40, y: 40 },
      panelMinimized: false,
      selectedNoteId: 'existing-note',
    }

    __resetPanelBusForTests()
    const user = userEvent.setup()
    render(<App getPageSelection={() => ({ text: '' })} />)

    await user.click(await screen.findByRole('button', { name: 'Show note editor' }))
    const content = await screen.findByRole('textbox', { name: 'Note content' })
    expect(content.textContent).toBe(existing.content)

    const title = screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement
    expect(title.value).toBe('Saved title')
  })

  it('flushes notes when closing and when the page is hidden', async () => {
    const fake = installFakeChrome()
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')
    await user.click(screen.getByRole('button', { name: 'New note' }))

    const content = await screen.findByRole('textbox', { name: 'Note content' })
    await user.type(content, 'Flush me')

    await user.click(screen.getByRole('button', { name: 'Close Keep Notes' }))
    await waitFor(() => expect(storedNotes(fake.data)).toHaveLength(1))

    panelBus.open()
    await user.click(await screen.findByRole('button', { name: 'Show note editor' }))
    await screen.findByRole('textbox', { name: 'Note content' })

    window.dispatchEvent(new Event('pagehide'))

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })

    await waitFor(() =>
      expect((storedNotes(fake.data)[0] as Note).content).toContain('Flush me')
    )
  })

  it('handles keyboard shortcuts and escape navigation', async () => {
    installFakeChrome()
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')

    const panel = document.querySelector('[data-keep-notes-panel]') as HTMLElement
    fireEvent.keyDown(panel, { key: 'Enter', ctrlKey: true })

    const content = await screen.findByRole('textbox', { name: 'Note content' })
    fireEvent.keyDown(content, { key: 'Escape' })
    expect(document.activeElement).toBe(panel)

    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(panelBus.getSnapshot().visible).toBe(false))

    panelBus.open()
    await screen.findByRole('button', { name: 'Show note editor' })
    await user.click(screen.getByRole('button', { name: 'Note actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete note' }))
    expect(screen.getByText('Delete this note?')).toBeTruthy()

    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText('Delete this note?')).toBeNull())

    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(panelBus.getSnapshot().visible).toBe(false))
  })

  it('refreshes notes added in other tabs from the header', async () => {
    const fake = installFakeChrome()
    const user = userEvent.setup()
    const now = Date.now()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')

    fake.data[`${NOTE_KEY_PREFIX}other-tab`] = {
      id: 'other-tab',
      title: 'From another tab',
      customTitle: true,
      content: 'Written somewhere else.',
      createdAt: now - 1000,
      updatedAt: now - 500,
    }

    await user.click(screen.getByRole('button', { name: 'Refresh notes' }))
    expect(await screen.findByText('Notes refreshed')).toBeTruthy()

    expect(await screen.findByText('From another tab')).toBeTruthy()

    fake.get.mockRejectedValueOnce(new Error('read failed'))
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await user.click(screen.getByRole('button', { name: 'Refresh notes' }))
    expect(await screen.findByText('Could not refresh notes')).toBeTruthy()
  })

  it('pins notes from the note menu and groups them first', async () => {
    const fake = installFakeChrome()
    const user = userEvent.setup()
    const now = Date.now()
    fake.data[`${NOTE_KEY_PREFIX}older`] = {
      id: 'older',
      title: 'Older note',
      customTitle: true,
      content: 'Old content',
      createdAt: now - 5000,
      updatedAt: now - 5000,
    }
    fake.data[`${NOTE_KEY_PREFIX}newer`] = {
      id: 'newer',
      title: 'Newer note',
      customTitle: true,
      content: 'New content',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    }

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('Older note')
    expect(screen.queryByText(/Pinned \(/)).toBeNull()

    const olderItem = screen.getByText('Older note').closest('li') as HTMLElement
    await user.click(within(olderItem).getByRole('button', { name: 'Note actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Pin note' }))

    const pinnedList = await screen.findByRole('list', { name: 'Pinned notes' })
    expect(within(pinnedList).getByText('Older note')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pinned (1)' })).toBeTruthy()
    await waitFor(() =>
      expect(storedNotes(fake.data).find((item) => item.id === 'older')?.pinned).toBe(true)
    )

    await user.click(screen.getByRole('button', { name: 'Pinned (1)' }))
    expect(screen.queryByRole('list', { name: 'Pinned notes' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Pinned (1)' }))

    const pinnedItem = screen.getByText('Older note').closest('li') as HTMLElement
    await user.click(within(pinnedItem).getByRole('button', { name: 'Note actions' }))
    expect(screen.getByRole('menu', { name: 'Note actions' })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Unpin note' }), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(panelBus.getSnapshot().visible).toBe(true)

    await user.click(within(pinnedItem).getByRole('button', { name: 'Note actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Unpin note' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Pinned notes' })).toBeNull())
  })

  it('filters the list to pinned notes with the Pinned tab', async () => {
    const fake = installFakeChrome()
    const user = userEvent.setup()
    const now = Date.now()
    fake.data[`${NOTE_KEY_PREFIX}older`] = {
      id: 'older',
      title: 'Older note',
      customTitle: true,
      content: 'Old content',
      pinned: true,
      createdAt: now - 5000,
      updatedAt: now - 5000,
    }
    fake.data[`${NOTE_KEY_PREFIX}newer`] = {
      id: 'newer',
      title: 'Newer note',
      customTitle: true,
      content: 'New content',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    }

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('Older note')

    const allTab = screen.getByRole('tab', { name: 'All notes' })
    const pinnedTab = screen.getByRole('tab', { name: 'Pinned notes' })
    expect(allTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: 'Pinned (1)' })).toBeTruthy()
    expect(screen.getByText('Newer note')).toBeTruthy()
    expect(screen.getByText('2 notes')).toBeTruthy()

    await user.click(pinnedTab)
    expect(pinnedTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: 'Pinned notes' })).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Pinned notes' })).getByText('Older note')).toBeTruthy()
    expect(screen.queryByText('Newer note')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pinned (1)' })).toBeNull()
    expect(screen.getByText('1 of 2 notes')).toBeTruthy()

    await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'new')
    expect(screen.getByText(/No pinned notes match/)).toBeTruthy()
    await user.click(screen.getByText('Clear search'))

    fireEvent.keyDown(pinnedTab, { key: 'ArrowLeft' })
    expect(allTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(allTab)
    expect(screen.getByText('Newer note')).toBeTruthy()

    fireEvent.keyDown(allTab, { key: 'End' })
    const pinnedItem = screen.getByText('Older note').closest('li') as HTMLElement
    await user.click(within(pinnedItem).getByRole('button', { name: 'Note actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Unpin note' }))
    expect(await screen.findByText('No pinned notes')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Show all notes' }))
    expect(allTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Older note')).toBeTruthy()
    expect(screen.getByText('Newer note')).toBeTruthy()
  })

  it('shows load errors and retries loading', async () => {
    const fake = installFakeChrome()
    fake.get.mockRejectedValue(new Error('read failed'))
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)

    const banner = await screen.findByText(/Some saved data could not be restored/)
    expect(banner).toBeTruthy()

    fake.get.mockResolvedValue({})
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() =>
      expect(screen.queryByText(/Some saved data could not be restored/)).toBeNull()
    )
  })

  it('shows save errors as a toast and retries from the footer', async () => {
    const fake = installFakeChrome()
    fake.set.mockRejectedValue(new Error('write failed'))
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')
    await user.click(screen.getByRole('button', { name: 'New note' }))

    const content = await screen.findByRole('textbox', { name: 'Note content' })
    await user.type(content, 'Unsaved words')

    await waitFor(() => expect(screen.getAllByText('Unable to save').length).toBeGreaterThan(0))

    await user.click(screen.getByRole('button', { name: 'Show notes list' }))
    await waitFor(() => expect(screen.getAllByText(/Unable to save/).length).toBeGreaterThan(0))

    await user.click(screen.getByRole('button', { name: 'Show note editor' }))
    fake.set.mockResolvedValue(undefined)
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy())
  })

  it('cycles the theme from the footer', async () => {
    installFakeChrome()
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')

    await user.click(screen.getByRole('button', { name: /Theme: Light/ }))
    await user.click(screen.getByRole('button', { name: /Theme: Dark/ }))

    expect(screen.getByRole('button', { name: /Theme: Light/ })).toBeTruthy()
  })

  it('resumes automatic titles after a custom title is cleared', async () => {
    installFakeChrome()
    const user = userEvent.setup()

    render(<App getPageSelection={() => ({ text: '' })} />)
    await screen.findByText('No notes yet')
    await user.click(screen.getByRole('button', { name: 'New note' }))

    const content = await screen.findByRole('textbox', { name: 'Note content' })
    await user.type(content, 'Automatic title from content{enter}More text')

    const title = screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement
    await waitFor(() => expect(title.value).toBe('Automatic title from content'))

    await user.click(title)
    await user.clear(title)
    await user.type(title, 'Temporary custom title')
    await waitFor(() => expect(title.value).toBe('Temporary custom title'))

    await user.clear(title)
    await user.click(content)
    await waitFor(() => expect(title.value).toBe('Automatic title from content'))
  })
})
