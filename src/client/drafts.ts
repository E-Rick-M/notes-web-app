import type { JSONContent } from '@tiptap/react'
import { isSafeLink } from './links'

export const DRAFT_STORAGE_KEY = 'noteapp.guest-drafts.v1'
export const DRAFT_STORAGE_VERSION = 1 as const
export const CONTENT_SCHEMA_VERSION = 1 as const

const ALLOWED_NODES = new Set([
  'doc',
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'hardBreak',
])

const ALLOWED_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link'])

export interface GuestDraft {
  id: string
  title: string
  content: JSONContent
  contentSchemaVersion: typeof CONTENT_SCHEMA_VERSION
  createdAt: string
  updatedAt: string
}

export interface GuestDraftState {
  storageVersion: typeof DRAFT_STORAGE_VERSION
  activeDraftId: string | null
  drafts: GuestDraft[]
}

export interface DraftStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export class DraftStorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'DraftStorageError'
  }
}

export function emptyDraftState(): GuestDraftState {
  return {
    storageVersion: DRAFT_STORAGE_VERSION,
    activeDraftId: null,
    drafts: [],
  }
}

export function createGuestDraft(
  id: string = crypto.randomUUID(),
  date = new Date(),
): GuestDraft {
  const timestamp = date.toISOString()

  return {
    id,
    title: '',
    content: {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    },
    contentSchemaVersion: CONTENT_SCHEMA_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function loadDraftState(storage: DraftStorage): GuestDraftState {
  let storedValue: string | null

  try {
    storedValue = storage.getItem(DRAFT_STORAGE_KEY)
  } catch (error) {
    throw new DraftStorageError('Browser storage is unavailable.', { cause: error })
  }

  if (storedValue === null) {
    return emptyDraftState()
  }

  try {
    const parsed: unknown = JSON.parse(storedValue)

    if (!isDraftState(parsed)) {
      throw new Error('Unsupported or malformed draft data')
    }

    return parsed
  } catch (error) {
    throw new DraftStorageError(
      'Saved drafts could not be read. They were left untouched in this browser.',
      { cause: error },
    )
  }
}

export function saveDraftState(storage: DraftStorage, state: GuestDraftState): void {
  try {
    storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    throw new DraftStorageError('Draft changes could not be saved in this browser.', {
      cause: error,
    })
  }
}

export function clearDraftState(storage: DraftStorage): void {
  try {
    storage.removeItem(DRAFT_STORAGE_KEY)
  } catch (error) {
    throw new DraftStorageError('Saved drafts could not be cleared.', { cause: error })
  }
}

function isDraftState(value: unknown): value is GuestDraftState {
  if (!isRecord(value) || value.storageVersion !== DRAFT_STORAGE_VERSION) {
    return false
  }

  if (value.activeDraftId !== null && typeof value.activeDraftId !== 'string') {
    return false
  }

  if (!Array.isArray(value.drafts) || !value.drafts.every(isGuestDraft)) {
    return false
  }

  return (
    value.activeDraftId === null ||
    value.drafts.some((draft) => draft.id === value.activeDraftId)
  )
}

function isGuestDraft(value: unknown): value is GuestDraft {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    value.contentSchemaVersion === CONTENT_SCHEMA_VERSION &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isTiptapContent(value.content, true)
  )
}

function isTiptapContent(value: unknown, isRoot = false): value is JSONContent {
  if (!isRecord(value) || typeof value.type !== 'string' || !ALLOWED_NODES.has(value.type)) {
    return false
  }

  if (isRoot && value.type !== 'doc') {
    return false
  }

  if (value.text !== undefined && typeof value.text !== 'string') {
    return false
  }

  if (
    value.content !== undefined &&
    (!Array.isArray(value.content) || !value.content.every((item) => isTiptapContent(item)))
  ) {
    return false
  }

  if (
    value.marks !== undefined &&
    (!Array.isArray(value.marks) ||
      !value.marks.every(isAllowedMark))
  ) {
    return false
  }

  return value.attrs === undefined || isRecord(value.attrs)
}

function isAllowedMark(mark: unknown): boolean {
  if (!isRecord(mark) || typeof mark.type !== 'string' || !ALLOWED_MARKS.has(mark.type)) {
    return false
  }

  if (mark.attrs !== undefined && !isRecord(mark.attrs)) {
    return false
  }

  if (mark.type === 'link') {
    return (
      isRecord(mark.attrs) &&
      typeof mark.attrs.href === 'string' &&
      isSafeLink(mark.attrs.href)
    )
  }

  return true
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
