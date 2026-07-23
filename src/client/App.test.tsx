import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./auth-client', () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false, refetch: vi.fn() }),
  },
}))

import { App, DRAFT_STORAGE_KEY } from './App'
import {
  createGuestDraft,
  emptyDraftState,
  saveDraftState,
  type GuestDraftState,
} from './drafts'

function savedState(): GuestDraftState {
  const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY)
  if (stored === null) {
    throw new Error('Expected saved guest drafts')
  }

  return JSON.parse(stored) as GuestDraftState
}

describe('guest workspace', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('creates and autosaves a titled rich-text draft in this browser', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Create your first draft' }))
    await user.type(screen.getByRole('textbox', { name: 'Note title' }), 'Release notes')

    const editor = screen.getByRole('textbox', { name: 'Note content' })
    await user.click(editor)
    await user.type(editor, 'A private first draft.')

    expect(screen.getByRole('toolbar', { name: 'Text formatting' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Underline' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()

    await waitFor(
      () => {
        const state = savedState()
        expect(state.drafts).toHaveLength(1)
        expect(state.drafts[0]?.title).toBe('Release notes')
        expect(JSON.stringify(state.drafts[0]?.content)).toContain('A private first draft.')
      },
      { timeout: 2_000 },
    )

    expect(screen.getByText('Saved locally')).toBeTruthy()
  })

  it('keeps multiple drafts and lets the visitor delete one explicitly', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Create your first draft' }))
    await user.type(screen.getByRole('textbox', { name: 'Note title' }), 'First thought')
    await user.click(screen.getByRole('button', { name: 'New draft' }))
    await user.type(screen.getByRole('textbox', { name: 'Note title' }), 'Second thought')

    expect(screen.getByRole('button', { name: 'Delete First thought' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete Second thought' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Delete Second thought' }))

    expect(screen.queryByRole('button', { name: 'Delete Second thought' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveProperty(
      'value',
      'First thought',
    )
  })

  it('opens authentication as a separate workspace with a visible registration option', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Create your first draft' }))
    await user.type(screen.getByRole('textbox', { name: 'Note title' }), 'Private thought')
    await user.click(screen.getByRole('button', { name: 'Sign in / Register' }))

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: 'Note title' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Show account creation form' }))
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy()
    expect(screen.getByLabelText('Name')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Close account panel' }))
    expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveProperty(
      'value',
      'Private thought',
    )
  })

  it('keeps editor documents isolated when switching between drafts', async () => {
    const user = userEvent.setup()
    const first = createGuestDraft('first')
    first.title = 'First note'
    first.content = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First body' }] }],
    }
    const second = createGuestDraft('second')
    second.title = 'Second note'
    second.content = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second body' }] }],
    }
    saveDraftState(window.localStorage, {
      ...emptyDraftState(),
      activeDraftId: first.id,
      drafts: [first, second],
    })
    render(<App />)

    expect(screen.getByRole('textbox', { name: 'Note content' }).textContent).toBe('First body')
    await user.click(screen.getByRole('button', { name: /^Second note/ }))

    expect(screen.getByRole('textbox', { name: 'Note content' }).textContent).toBe('Second body')
  })

  it('does not overwrite malformed local data and offers explicit recovery', () => {
    const raw = '{"storageVersion":99,"drafts":[]}'
    window.localStorage.setItem(DRAFT_STORAGE_KEY, raw)

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Your saved drafts could not be opened' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(window.localStorage.getItem(DRAFT_STORAGE_KEY)).toBe(raw)
  })

  it('shows a recoverable error when browser storage rejects a save', async () => {
    const user = userEvent.setup()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Create your first draft' }))

    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy(),
      { timeout: 2_000 },
    )

    expect(screen.getByRole('alert').textContent).toContain('current edits are still open')
    setItem.mockRestore()
  })

  it('rejects unsafe link protocols from the editor toolbar', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValue('javascript:alert(1)')
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Create your first draft' }))
    await user.click(screen.getByRole('button', { name: 'Link' }))

    expect(alert).toHaveBeenCalledWith('Use an http, https, or email link.')
  })

  it('supports keyboard-driven title editing', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Create your first draft' }))
    const title = screen.getByRole('textbox', { name: 'Note title' })

    fireEvent.change(title, { target: { value: 'Keyboard note' } })

    expect(title).toHaveProperty('value', 'Keyboard note')
  })
})
