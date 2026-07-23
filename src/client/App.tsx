import { EditorContent, type Editor, type JSONContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccountControl } from './AccountControl'
import { AuthPanel } from './AuthPanel'
import { authClient } from './auth-client'
import {
  clearDraftState,
  createGuestDraft,
  DRAFT_STORAGE_KEY,
  emptyDraftState,
  loadDraftState,
  saveDraftState,
  type GuestDraft,
  type GuestDraftState,
} from './drafts'
import { isSafeLink, normalizeLink } from './links'

type SaveStatus = 'saved' | 'saving' | 'error'

interface InitialDrafts {
  state: GuestDraftState
  error: string | null
}

const TITLE_LIMIT = 160
const SAVE_DELAY_MS = 650

export function App() {
  const [initialDrafts] = useState<InitialDrafts>(() => readInitialDrafts())
  const [draftState, setDraftState] = useState(initialDrafts.state)
  const [loadError, setLoadError] = useState(initialDrafts.error)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveRevision, setSaveRevision] = useState(0)
  const [accountOpen, setAccountOpen] = useState(false)
  const { data: session, isPending: sessionPending, refetch: refetchSession } =
    authClient.useSession()
  const stateRef = useRef(draftState)
  const hasUnsavedChanges = useRef(false)

  const activeDraft =
    draftState.drafts.find((draft) => draft.id === draftState.activeDraftId) ?? null

  const sortedDrafts = useMemo(
    () =>
      [...draftState.drafts].sort(
        (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
      ),
    [draftState.drafts],
  )

  const commit = useCallback((update: (current: GuestDraftState) => GuestDraftState) => {
    setDraftState((current) => {
      const next = update(current)
      stateRef.current = next
      return next
    })
    hasUnsavedChanges.current = true
    setSaveError(null)
    setSaveStatus('saving')
    setSaveRevision((revision) => revision + 1)
  }, [])

  const persistDrafts = useCallback((state: GuestDraftState) => {
    try {
      saveDraftState(window.localStorage, state)
      hasUnsavedChanges.current = false
      setSaveStatus('saved')
      setSaveError(null)
    } catch (error) {
      setSaveStatus('error')
      setSaveError(error instanceof Error ? error.message : 'Draft changes could not be saved.')
    }
  }, [])

  useEffect(() => {
    if (saveRevision === 0 || loadError !== null) {
      return
    }

    const timeout = window.setTimeout(() => persistDrafts(draftState), SAVE_DELAY_MS)

    return () => window.clearTimeout(timeout)
  }, [draftState, loadError, persistDrafts, saveRevision])

  useEffect(() => {
    const flushDrafts = () => {
      if (!hasUnsavedChanges.current || loadError !== null) {
        return
      }

      try {
        saveDraftState(window.localStorage, stateRef.current)
        hasUnsavedChanges.current = false
      } catch {
        // The visible save state already provides the recoverable path while the page is open.
      }
    }

    window.addEventListener('pagehide', flushDrafts)
    return () => window.removeEventListener('pagehide', flushDrafts)
  }, [loadError])

  const createDraft = () => {
    const draft = createGuestDraft()

    commit((current) => ({
      ...current,
      activeDraftId: draft.id,
      drafts: [...current.drafts, draft],
    }))
  }

  const selectDraft = (draftId: string) => {
    if (draftId === draftState.activeDraftId) {
      return
    }

    commit((current) => ({ ...current, activeDraftId: draftId }))
  }

  const updateDraft = useCallback(
    (draftId: string, change: Partial<Pick<GuestDraft, 'title' | 'content'>>) => {
      commit((current) => ({
        ...current,
        drafts: current.drafts.map((draft) =>
          draft.id === draftId
            ? {
                ...draft,
                ...change,
                updatedAt: new Date().toISOString(),
              }
            : draft,
        ),
      }))
    },
    [commit],
  )

  const deleteDraft = (draft: GuestDraft) => {
    const title = draft.title.trim() || 'Untitled note'

    if (!window.confirm(`Delete “${title}” from this browser?`)) {
      return
    }

    commit((current) => {
      const drafts = current.drafts.filter((item) => item.id !== draft.id)
      const activeDraftId =
        current.activeDraftId === draft.id ? (drafts[0]?.id ?? null) : current.activeDraftId

      return { ...current, activeDraftId, drafts }
    })
  }

  const retrySave = () => {
    hasUnsavedChanges.current = true
    setSaveStatus('saving')
    setSaveRevision((revision) => revision + 1)
  }

  const retryLoad = () => {
    const next = readInitialDrafts()
    setLoadError(next.error)

    if (next.error === null) {
      stateRef.current = next.state
      setDraftState(next.state)
      setSaveStatus('saved')
      setSaveError(null)
    }
  }

  const startFresh = () => {
    if (!window.confirm('Clear the unreadable local draft data and start fresh?')) {
      return
    }

    try {
      clearDraftState(window.localStorage)
      const next = emptyDraftState()
      stateRef.current = next
      setDraftState(next)
      setLoadError(null)
      setSaveStatus('saved')
      setSaveError(null)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Browser storage is unavailable.')
    }
  }

  if (loadError !== null) {
    return (
      <main className="recovery-shell">
        <section className="recovery-card" aria-labelledby="storage-error-title">
          <div className="brand-mark" aria-hidden="true">
            N
          </div>
          <p className="eyebrow">Local workspace paused</p>
          <h1 id="storage-error-title">Your saved drafts could not be opened</h1>
          <p>{loadError}</p>
          <p className="quiet-copy">
            NoteApp will not replace unreadable data automatically. You can retry or explicitly
            clear this browser's local draft data.
          </p>
          <div className="recovery-actions">
            <button className="primary-button" type="button" onClick={retryLoad}>
              Try again
            </button>
            <button className="secondary-button danger-text" type="button" onClick={startFresh}>
              Clear local drafts
            </button>
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Guest drafts">
        <header className="sidebar-header">
          <a className="brand" href="/" aria-label="NoteApp home">
            <span className="brand-mark" aria-hidden="true">
              N
            </span>
            <span>
              <strong>NoteApp</strong>
              <small>Local workspace</small>
            </span>
          </a>
          <button className="new-draft-button" type="button" onClick={createDraft}>
            <span aria-hidden="true">+</span>
            New draft
          </button>
        </header>

        <div className="draft-list-heading">
          <span>Your drafts</span>
          <span>{draftState.drafts.length}</span>
        </div>

        <nav className="draft-list" aria-label="Draft list">
          {sortedDrafts.length === 0 ? (
            <p className="list-empty">No drafts yet. Start with a thought, a list, or a blank page.</p>
          ) : (
            sortedDrafts.map((draft) => (
              <div
                className={`draft-row ${draft.id === activeDraft?.id ? 'is-active' : ''}`}
                key={draft.id}
              >
                <button
                  className="draft-select"
                  type="button"
                  aria-current={draft.id === activeDraft?.id ? 'page' : undefined}
                  onClick={() => selectDraft(draft.id)}
                >
                  <strong>{draft.title.trim() || 'Untitled note'}</strong>
                  <span>{formatUpdatedAt(draft.updatedAt)}</span>
                </button>
                <button
                  className="delete-draft"
                  type="button"
                  aria-label={`Delete ${draft.title.trim() || 'Untitled note'}`}
                  onClick={() => deleteDraft(draft)}
                >
                  ×
                </button>
              </div>
            ))
          )}
        </nav>

        <footer className="local-notice">
          <span className="local-notice-icon" aria-hidden="true">
            ◉
          </span>
          <p>
            <strong>Stored only in this browser</strong>
            Clearing site data or changing devices can remove these drafts.
          </p>
        </footer>
      </aside>

      <main className="workspace">
        <header className="workspace-header">
          <div>
            <p className="eyebrow">Guest draft</p>
            <p className={`save-status status-${saveStatus}`} role="status" aria-live="polite">
              <span aria-hidden="true" />
              {saveStatus === 'saving'
                ? 'Saving locally…'
                : saveStatus === 'error'
                  ? 'Local save failed'
                  : 'Saved locally'}
            </p>
          </div>
          <div className="header-actions">
            <div className="header-assurance">
              <span aria-hidden="true">↘</span>
              Draft not sent to a server
            </div>
            <AccountControl
              isPending={sessionPending}
              name={session?.user.name}
              onOpen={() => setAccountOpen(true)}
            />
          </div>
        </header>

        {accountOpen ? (
          <div className="auth-page">
            <AuthPanel
              initialMode={session ? 'sessions' : 'sign-in'}
              currentSessionId={session?.session.id}
              signedInEmail={session?.user.email}
              signedInName={session?.user.name}
              onClose={() => setAccountOpen(false)}
              onSessionChange={() => void refetchSession()}
            />
          </div>
        ) : (
          <>
            {saveError !== null ? (
              <div className="save-error" role="alert">
                <span>{saveError} Your current edits are still open.</span>
                <button type="button" onClick={retrySave}>
                  Retry
                </button>
              </div>
            ) : null}

            {activeDraft === null ? (
              <section className="empty-workspace" aria-labelledby="empty-title">
                <span className="empty-glyph" aria-hidden="true">
                  ✦
                </span>
                <p className="eyebrow">A quiet place to begin</p>
                <h1 id="empty-title">Write it down before it slips away.</h1>
                <p>
                  Create a private guest draft. It autosaves in this browser and stays off the server.
                </p>
                <button className="primary-button" type="button" onClick={createDraft}>
                  Create your first draft
                </button>
              </section>
            ) : (
              <article className="document-shell">
                <input
                  className="title-input"
                  aria-label="Note title"
                  maxLength={TITLE_LIMIT}
                  placeholder="Untitled note"
                  value={activeDraft.title}
                  onChange={(event) =>
                    updateDraft(activeDraft.id, { title: event.currentTarget.value })
                  }
                />
                <GuestEditor
                  key={activeDraft.id}
                  draft={activeDraft}
                  onContentChange={(content) => updateDraft(activeDraft.id, { content })}
                />
              </article>
            )}
          </>
        )}
      </main>
    </div>
  )
}

interface GuestEditorProps {
  draft: GuestDraft
  onContentChange(content: JSONContent): void
}

function GuestEditor({ draft, onContentChange }: GuestEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: {
          autolink: true,
          defaultProtocol: 'https',
          openOnClick: false,
          isAllowedUri: (url, { defaultValidate }) =>
            defaultValidate(url) && isSafeLink(url),
        },
      }),
    ],
    content: draft.content,
    editorProps: {
      attributes: {
        'aria-label': 'Note content',
        class: 'note-editor',
        role: 'textbox',
        'aria-multiline': 'true',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: currentEditor }) => onContentChange(currentEditor.getJSON()),
  })

  return (
    <div className="editor-frame">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}

function EditorToolbar({ editor }: { editor: Editor | null }) {
  const [, setRevision] = useState(0)

  useEffect(() => {
    if (editor === null) {
      return
    }

    const refresh = () => setRevision((revision) => revision + 1)
    editor.on('selectionUpdate', refresh)
    editor.on('transaction', refresh)

    return () => {
      editor.off('selectionUpdate', refresh)
      editor.off('transaction', refresh)
    }
  }, [editor])

  const setLink = () => {
    if (editor === null) {
      return
    }

    const previousUrl = editor.getAttributes('link').href as string | undefined
    const answer = window.prompt('Link address', previousUrl ?? '')

    if (answer === null) {
      return
    }

    if (answer.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }

    const url = normalizeLink(answer)

    if (!isSafeLink(url)) {
      window.alert('Use an http, https, or email link.')
      return
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  return (
    <div className="editor-toolbar" role="toolbar" aria-label="Text formatting">
      <ToolbarButton
        label="Paragraph"
        active={editor?.isActive('paragraph')}
        onClick={() => editor?.chain().focus().setParagraph().run()}
      >
        ¶
      </ToolbarButton>
      <ToolbarButton
        label="Heading 1"
        active={editor?.isActive('heading', { level: 1 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        H1
      </ToolbarButton>
      <ToolbarButton
        label="Heading 2"
        active={editor?.isActive('heading', { level: 2 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        H2
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Bold"
        active={editor?.isActive('bold')}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <strong>B</strong>
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={editor?.isActive('italic')}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <em>I</em>
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        active={editor?.isActive('underline')}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <u>U</u>
      </ToolbarButton>
      <ToolbarButton
        label="Strike"
        active={editor?.isActive('strike')}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
      >
        <s>S</s>
      </ToolbarButton>
      <ToolbarButton
        label="Inline code"
        active={editor?.isActive('code')}
        onClick={() => editor?.chain().focus().toggleCode().run()}
      >
        {'<>'}
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Bullet list"
        active={editor?.isActive('bulletList')}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        • List
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={editor?.isActive('orderedList')}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        1. List
      </ToolbarButton>
      <ToolbarButton
        label="Blockquote"
        active={editor?.isActive('blockquote')}
        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
      >
        “ ”
      </ToolbarButton>
      <ToolbarButton
        label="Code block"
        active={editor?.isActive('codeBlock')}
        onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
      >
        Code
      </ToolbarButton>
      <ToolbarButton label="Horizontal rule" onClick={() => editor?.chain().focus().setHorizontalRule().run()}>
        ―
      </ToolbarButton>
      <ToolbarButton label="Link" active={editor?.isActive('link')} onClick={setLink}>
        Link
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Undo"
        disabled={!editor?.can().chain().focus().undo().run()}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        ↶
      </ToolbarButton>
      <ToolbarButton
        label="Redo"
        disabled={!editor?.can().chain().focus().redo().run()}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        ↷
      </ToolbarButton>
    </div>
  )
}

interface ToolbarButtonProps {
  label: string
  active?: boolean
  disabled?: boolean
  onClick(): void
  children: React.ReactNode
}

function ToolbarButton({ label, active, disabled, onClick, children }: ToolbarButtonProps) {
  return (
    <button
      className={active ? 'is-active' : undefined}
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function ToolbarDivider() {
  return <span className="toolbar-divider" aria-hidden="true" />
}

function readInitialDrafts(): InitialDrafts {
  try {
    return { state: loadDraftState(window.localStorage), error: null }
  } catch (error) {
    return {
      state: emptyDraftState(),
      error: error instanceof Error ? error.message : 'Browser storage is unavailable.',
    }
  }
}

function formatUpdatedAt(value: string): string {
  const timestamp = Date.parse(value)

  if (!Number.isFinite(timestamp)) {
    return 'Recently edited'
  }

  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))

  if (elapsedMinutes < 1) {
    return 'Just now'
  }

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`
  }

  if (elapsedMinutes < 1_440) {
    return `${Math.floor(elapsedMinutes / 60)}h ago`
  }

  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(timestamp)
}

export { DRAFT_STORAGE_KEY }
