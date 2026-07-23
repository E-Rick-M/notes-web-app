import { useState } from 'react'
import { AuthPanel } from './AuthPanel'
import { authClient } from './auth-client'

export function AccountControl() {
  const { data: session, isPending, refetch } = authClient.useSession()
  const [panelOpen, setPanelOpen] = useState(false)

  return (
    <>
      <button
        className={`account-button ${session ? 'is-signed-in' : ''}`}
        type="button"
        disabled={isPending}
        onClick={() => setPanelOpen(true)}
      >
        {session ? (
          <>
            <span className="account-avatar" aria-hidden="true">
              {session.user.name.trim().charAt(0).toUpperCase() || 'N'}
            </span>
            <span className="account-name">{session.user.name}</span>
          </>
        ) : isPending ? (
          'Checking account…'
        ) : (
          'Sign in'
        )}
      </button>

      {panelOpen ? (
        <AuthPanel
          initialMode={session ? 'sessions' : 'sign-in'}
          currentSessionId={session?.session.id}
          signedInEmail={session?.user.email}
          signedInName={session?.user.name}
          onClose={() => setPanelOpen(false)}
          onSessionChange={() => void refetch()}
        />
      ) : null}
    </>
  )
}
