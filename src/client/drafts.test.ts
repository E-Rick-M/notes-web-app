import { describe, expect, it } from 'vitest'
import {
  createGuestDraft,
  DRAFT_STORAGE_KEY,
  DraftStorageError,
  emptyDraftState,
  loadDraftState,
  saveDraftState,
  type DraftStorage,
} from './drafts'

class MemoryStorage implements DraftStorage {
  readonly values = new Map<string, string>()

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }

  removeItem(key: string) {
    this.values.delete(key)
  }
}

describe('guest draft storage', () => {
  it('starts empty when this browser has no saved drafts', () => {
    expect(loadDraftState(new MemoryStorage())).toEqual(emptyDraftState())
  })

  it('round-trips multiple drafts with separate Tiptap JSON documents', () => {
    const storage = new MemoryStorage()
    const first = createGuestDraft('first', new Date('2026-07-23T10:00:00.000Z'))
    const second = createGuestDraft('second', new Date('2026-07-23T11:00:00.000Z'))
    first.title = 'Research notes'
    first.content = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep this local.' }] }],
    }
    const state = {
      ...emptyDraftState(),
      activeDraftId: second.id,
      drafts: [first, second],
    }

    saveDraftState(storage, state)

    expect(loadDraftState(storage)).toEqual(state)
  })

  it('rejects unknown versions without replacing the stored value', () => {
    const storage = new MemoryStorage()
    const raw = JSON.stringify({ storageVersion: 2, activeDraftId: null, drafts: [] })
    storage.setItem(DRAFT_STORAGE_KEY, raw)

    expect(() => loadDraftState(storage)).toThrow(DraftStorageError)
    expect(storage.getItem(DRAFT_STORAGE_KEY)).toBe(raw)
  })

  it('rejects unapproved editor content instead of silently discarding it', () => {
    const storage = new MemoryStorage()
    const draft = createGuestDraft('unsafe')
    draft.content = { type: 'doc', content: [{ type: 'image', attrs: { src: 'example' } }] }
    storage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ ...emptyDraftState(), activeDraftId: draft.id, drafts: [draft] }),
    )

    expect(() => loadDraftState(storage)).toThrow(DraftStorageError)
  })

  it('rejects unsafe links in stored editor JSON', () => {
    const storage = new MemoryStorage()
    const draft = createGuestDraft('unsafe-link')
    draft.content = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Click me',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
      ],
    }
    storage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ ...emptyDraftState(), activeDraftId: draft.id, drafts: [draft] }),
    )

    expect(() => loadDraftState(storage)).toThrow(DraftStorageError)
  })

  it('surfaces browser write failures while preserving the in-memory state', () => {
    const storage: DraftStorage = {
      getItem: () => null,
      removeItem: () => undefined,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      },
    }
    const state = emptyDraftState()

    expect(() => saveDraftState(storage, state)).toThrow(
      'Draft changes could not be saved in this browser.',
    )
    expect(state).toEqual(emptyDraftState())
  })
})
