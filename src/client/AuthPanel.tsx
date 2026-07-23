import { type FormEvent, useEffect, useId, useState } from 'react'
import { authClient } from './auth-client'

type AuthMode = 'sign-in' | 'sign-up' | 'sessions'

interface AuthPanelProps {
  initialMode?: AuthMode
  currentSessionId?: string
  signedInEmail?: string
  signedInName?: string
  onClose(): void
  onSessionChange(): void
}

interface ListedSession {
  id: string
  token: string
  expiresAt: Date | string
  createdAt: Date | string
  ipAddress?: string | null
  userAgent?: string | null
}

export function AuthPanel({
  initialMode = 'sign-in',
  currentSessionId,
  signedInEmail,
  signedInName,
  onClose,
  onSessionChange,
}: AuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState(signedInEmail ?? '')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setError(null)
    setPassword('')
  }

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError(null)

    if (mode === 'sign-up') {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      })
      setPending(false)

      if (result.error) {
        setError('Account creation could not be completed. Check your details and try again.')
        return
      }

      onSessionChange()
      onClose()
      return
    }

    const result = await authClient.signIn.email({
      email: email.trim(),
      password,
      rememberMe: true,
    })
    setPending(false)

    if (result.error) {
      setError('Email or password is incorrect.')
      return
    }

    onSessionChange()
    onClose()
  }

  return (
    <section
      className="auth-panel"
      aria-labelledby="auth-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <button className="auth-close" type="button" aria-label="Close account panel" autoFocus onClick={onClose}>
        ×
      </button>
      <div className="auth-brand">
        <span className="brand-mark" aria-hidden="true">N</span>
        <p className="eyebrow">Private by default</p>
      </div>

      {mode === 'sessions' ? (
          <SessionManager
            currentSessionId={currentSessionId}
            email={signedInEmail ?? ''}
            name={signedInName ?? 'Your account'}
            onSignedOut={() => {
              onSessionChange()
              onClose()
            }}
          />
      ) : (
        <>
          <AuthNavigation mode={mode} changeMode={changeMode} />
          <header className="auth-heading">
              <h1 id="auth-title">{authTitle(mode)}</h1>
              <p>{authDescription(mode)}</p>
            </header>

            {error ? <p className="auth-error" role="alert">{error}</p> : null}

            <form className="auth-form" onSubmit={submitCredentials}>
              {mode === 'sign-up' ? (
                <AuthField
                  label="Name"
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={setName}
                />
              ) : null}
              <AuthField
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={setEmail}
              />
              <AuthField
                label="Password"
                name="password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                value={password}
                onChange={setPassword}
              />
              <button className="primary-button auth-submit" type="submit" disabled={pending}>
                {pending ? 'Please wait…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
              </button>
            </form>

        </>
      )}
    </section>
  )
}

function SessionManager({
  currentSessionId,
  email,
  name,
  onSignedOut,
}: {
  currentSessionId?: string
  email: string
  name: string
  onSignedOut(): void
}) {
  const [sessions, setSessions] = useState<ListedSession[]>([])
  const [pending, setPending] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadSessions = async () => {
    setPending(true)
    setError(null)
    const result = await authClient.listSessions()
    setPending(false)

    if (result.error) {
      setError('Active sessions could not be loaded.')
      return
    }

    setSessions((result.data ?? []) as ListedSession[])
  }

  useEffect(() => {
    void loadSessions()
  }, [])

  const revoke = async (session: ListedSession) => {
    setError(null)
    const result = await authClient.revokeSession({ token: session.token })

    if (result.error) {
      setError('That session could not be revoked.')
      return
    }

    setSessions((current) => current.filter((item) => item.id !== session.id))
  }

  const revokeOthers = async () => {
    setError(null)
    const result = await authClient.revokeOtherSessions()

    if (result.error) {
      setError('Other sessions could not be revoked.')
      return
    }

    setSessions((current) => current.filter((session) => session.id === currentSessionId))
  }

  const signOut = async () => {
    const result = await authClient.signOut()
    if (result.error) {
      setError('Sign out could not be completed.')
      return
    }
    onSignedOut()
  }

  return (
    <>
      <header className="auth-heading account-heading">
        <p className="eyebrow">Signed in</p>
        <h1 id="auth-title">{name}</h1>
        <p>{email}</p>
      </header>

      {error ? <p className="auth-error" role="alert">{error}</p> : null}

      <section className="session-section" aria-labelledby="sessions-title">
        <div className="session-heading">
          <div>
            <h2 id="sessions-title">Active sessions</h2>
            <p>Devices currently signed in to your account.</p>
          </div>
          <button type="button" onClick={() => void loadSessions()} disabled={pending}>Refresh</button>
        </div>

        {pending ? <p className="session-state">Loading sessions…</p> : null}
        {!pending && sessions.length === 0 ? <p className="session-state">No active sessions found.</p> : null}
        <div className="session-list">
          {sessions.map((session) => {
            const current = session.id === currentSessionId
            return (
              <article className="session-row" key={session.id}>
                <div>
                  <strong>{sessionLabel(session.userAgent)}</strong>
                  <span>{current ? 'Current session' : `Expires ${formatSessionDate(session.expiresAt)}`}</span>
                </div>
                {current ? <span className="current-badge">This device</span> : (
                  <button type="button" onClick={() => void revoke(session)}>Revoke</button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <div className="account-actions">
        <button className="secondary-button" type="button" onClick={revokeOthers}>
          Sign out other devices
        </button>
        <button className="secondary-button danger-text" type="button" onClick={signOut}>
          Sign out
        </button>
      </div>
    </>
  )
}

interface AuthFieldProps {
  label: string
  name: string
  type?: 'text' | 'email' | 'password'
  value: string
  autoComplete: string
  minLength?: number
  maxLength?: number
  onChange(value: string): void
}

function AuthField({ label, name, type = 'text', value, onChange, ...inputProps }: AuthFieldProps) {
  const id = useId()
  return (
    <label className="auth-field" htmlFor={`${name}-${id}`}>
      <span>{label}</span>
      <input
        id={`${name}-${id}`}
        name={name}
        type={type}
        required
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        {...inputProps}
      />
    </label>
  )
}

function AuthNavigation({ mode, changeMode }: { mode: AuthMode; changeMode(mode: AuthMode): void }) {
  return (
    <nav className="auth-navigation" aria-label="Account options">
      <button
        className={mode === 'sign-in' ? 'is-active' : undefined}
        type="button"
        aria-label="Show sign-in form"
        aria-current={mode === 'sign-in' ? 'page' : undefined}
        onClick={() => changeMode('sign-in')}
      >
        Sign in
      </button>
      <button
        className={mode === 'sign-up' ? 'is-active' : undefined}
        type="button"
        aria-label="Show account creation form"
        aria-current={mode === 'sign-up' ? 'page' : undefined}
        onClick={() => changeMode('sign-up')}
      >
        Create account
      </button>
    </nav>
  )
}

function authTitle(mode: AuthMode): string {
  return mode === 'sign-up' ? 'Create your account' : 'Welcome back'
}

function authDescription(mode: AuthMode): string {
  if (mode === 'sign-up') {
    return 'Create an account with your email and password. No email confirmation is required.'
  }

  return 'Sign in with your email and password. Your current guest drafts remain local.'
}

function sessionLabel(userAgent?: string | null): string {
  if (!userAgent) return 'Unknown browser'
  if (userAgent.includes('Firefox')) return 'Firefox'
  if (userAgent.includes('Edg/')) return 'Microsoft Edge'
  if (userAgent.includes('Chrome')) return 'Chrome'
  if (userAgent.includes('Safari')) return 'Safari'
  return userAgent.slice(0, 64)
}

function formatSessionDate(value: Date | string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
