import { type FormEvent, useEffect, useId, useState } from 'react'
import { authClient } from './auth-client'

type AuthMode = 'sign-in' | 'sign-up' | 'forgot' | 'verify' | 'sessions'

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
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setMessage(null)
    setError(null)
    setPassword('')
  }

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    setMessage(null)

    if (mode === 'sign-up') {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: '/',
      })
      setPending(false)

      if (result.error) {
        setError('Account creation could not be completed. Check your details and try again.')
        return
      }

      setMessage('Check your email to verify your account before signing in.')
      setMode('verify')
      return
    }

    const result = await authClient.signIn.email({
      email: email.trim(),
      password,
      rememberMe: true,
    })
    setPending(false)

    if (result.error) {
      if (result.error.status === 403) {
        setMessage('Verify your email before signing in. You can resend the message below.')
        setMode('verify')
      } else {
        setError('Email or password is incorrect.')
      }
      return
    }

    onSessionChange()
    onClose()
  }

  const requestReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await authClient.requestPasswordReset({
      email: email.trim(),
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setPending(false)

    if (result.error) {
      setError('The reset request could not be sent. Try again shortly.')
      return
    }

    setMessage('If an account uses that email, a password reset message is on its way.')
  }

  const resendVerification = async () => {
    setPending(true)
    setError(null)
    const result = await authClient.sendVerificationEmail({
      email: email.trim(),
      callbackURL: '/',
    })
    setPending(false)

    if (result.error) {
      setError('The verification message could not be sent. Try again shortly.')
      return
    }

    setMessage('If the account needs verification, a fresh message is on its way.')
  }

  return (
    <div
      className="auth-overlay"
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="auth-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title">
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
            <header className="auth-heading">
              <h1 id="auth-title">{authTitle(mode)}</h1>
              <p>{authDescription(mode)}</p>
            </header>

            {message ? <p className="auth-message" role="status">{message}</p> : null}
            {error ? <p className="auth-error" role="alert">{error}</p> : null}

            {mode === 'sign-in' || mode === 'sign-up' ? (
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
            ) : null}

            {mode === 'forgot' ? (
              <form className="auth-form" onSubmit={requestReset}>
                <AuthField
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={setEmail}
                />
                <button className="primary-button auth-submit" type="submit" disabled={pending}>
                  {pending ? 'Sending…' : 'Send reset email'}
                </button>
              </form>
            ) : null}

            {mode === 'verify' ? (
              <div className="auth-form">
                <AuthField
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={setEmail}
                />
                <button
                  className="primary-button auth-submit"
                  type="button"
                  disabled={pending || email.trim() === ''}
                  onClick={resendVerification}
                >
                  {pending ? 'Sending…' : 'Resend verification'}
                </button>
              </div>
            ) : null}

            <AuthNavigation mode={mode} changeMode={changeMode} />
          </>
        )}
      </section>
    </div>
  )
}

export function ResetPasswordScreen() {
  const token = new URLSearchParams(window.location.search).get('token')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!token) {
      setError('This reset link is missing or invalid. Request a new one.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setPending(true)
    setError(null)
    const result = await authClient.resetPassword({ newPassword: password, token })
    setPending(false)

    if (result.error) {
      setError('This reset link is invalid or expired. Request a new one.')
      return
    }

    window.history.replaceState({}, '', '/')
    setPassword('')
    setConfirmPassword('')
    setMessage('Password updated. You can now return to NoteApp and sign in.')
  }

  return (
    <main className="recovery-shell">
      <section className="recovery-card auth-reset" aria-labelledby="reset-title">
        <div className="brand-mark" aria-hidden="true">N</div>
        <p className="eyebrow">Account recovery</p>
        <h1 id="reset-title">Choose a new password</h1>
        {message ? (
          <>
            <p className="auth-message" role="status">{message}</p>
            <a className="primary-button auth-return" href="/">Return to NoteApp</a>
          </>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <AuthField
              label="New password"
              name="new-password"
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={setPassword}
            />
            <AuthField
              label="Confirm new password"
              name="confirm-password"
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
            <button className="primary-button auth-submit" type="submit" disabled={pending}>
              {pending ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}
      </section>
    </main>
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
      {mode !== 'sign-in' ? <button type="button" onClick={() => changeMode('sign-in')}>Sign in</button> : null}
      {mode !== 'sign-up' ? <button type="button" onClick={() => changeMode('sign-up')}>Create account</button> : null}
      {mode !== 'forgot' ? <button type="button" onClick={() => changeMode('forgot')}>Forgot password?</button> : null}
    </nav>
  )
}

function authTitle(mode: AuthMode): string {
  if (mode === 'sign-up') return 'Create your account'
  if (mode === 'forgot') return 'Reset your password'
  if (mode === 'verify') return 'Check your email'
  return 'Welcome back'
}

function authDescription(mode: AuthMode): string {
  if (mode === 'sign-up') return 'Your guest drafts stay in this browser until you explicitly save them to your account.'
  if (mode === 'forgot') return 'Enter your email. The response is the same whether or not an account exists.'
  if (mode === 'verify') return 'Email verification is required before NoteApp creates a session.'
  return 'Sign in to prepare for account-backed notes. Your current guest drafts remain local.'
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
