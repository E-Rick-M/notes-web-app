import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  listSessions: vi.fn(),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('./auth-client', () => ({
  authClient: {
    signUp: { email: mocks.signUp },
    signIn: { email: mocks.signIn },
    listSessions: mocks.listSessions,
    revokeSession: mocks.revokeSession,
    revokeOtherSessions: mocks.revokeOtherSessions,
    signOut: mocks.signOut,
  },
}))

import { AuthPanel } from './AuthPanel'

const panelProps = {
  onClose: vi.fn(),
  onSessionChange: vi.fn(),
}

describe('account flows', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset())
    panelProps.onClose.mockReset()
    panelProps.onSessionChange.mockReset()
    mocks.signUp.mockResolvedValue({ data: {}, error: null })
    mocks.signIn.mockResolvedValue({ data: {}, error: null })
    mocks.listSessions.mockResolvedValue({ data: [], error: null })
    mocks.revokeSession.mockResolvedValue({ data: {}, error: null })
    mocks.revokeOtherSessions.mockResolvedValue({ data: {}, error: null })
    mocks.signOut.mockResolvedValue({ data: {}, error: null })
  })

  it('registers with email and password and immediately refreshes the session', async () => {
    const user = userEvent.setup()
    render(<AuthPanel {...panelProps} initialMode="sign-up" />)

    await user.type(screen.getByLabelText('Name'), 'Ada Writer')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(mocks.signUp).toHaveBeenCalledWith({
      name: 'Ada Writer',
      email: 'ada@example.com',
      password: 'password123',
    })
    expect(panelProps.onSessionChange).toHaveBeenCalledTimes(1)
    expect(panelProps.onClose).toHaveBeenCalledTimes(1)
  })

  it('shows a generic error when email and password sign-in fails', async () => {
    mocks.signIn.mockResolvedValue({ data: null, error: { status: 401 } })
    const user = userEvent.setup()
    render(<AuthPanel {...panelProps} />)

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('alert').textContent).toBe('Email or password is incorrect.')
  })

  it('lists sessions without rendering their tokens and revokes another device', async () => {
    mocks.listSessions.mockResolvedValue({
      data: [
        { id: 'current', token: 'secret-current', userAgent: 'Chrome', expiresAt: new Date() },
        { id: 'other', token: 'secret-other', userAgent: 'Firefox', expiresAt: new Date() },
      ],
      error: null,
    })
    const user = userEvent.setup()
    render(
      <AuthPanel
        {...panelProps}
        initialMode="sessions"
        currentSessionId="current"
        signedInEmail="ada@example.com"
        signedInName="Ada Writer"
      />,
    )

    await waitFor(() => expect(screen.getByText('Firefox')).toBeTruthy())
    expect(document.body.textContent).not.toContain('secret-other')
    await user.click(screen.getByRole('button', { name: 'Revoke' }))

    expect(mocks.revokeSession).toHaveBeenCalledWith({ token: 'secret-other' })
    expect(screen.queryByText('Firefox')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Sign out other devices' }))
    expect(mocks.revokeOtherSessions).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(mocks.signOut).toHaveBeenCalledTimes(1)
    expect(panelProps.onSessionChange).toHaveBeenCalledTimes(1)
  })
})
