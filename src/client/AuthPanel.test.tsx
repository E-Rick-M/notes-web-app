import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  requestReset: vi.fn(),
  sendVerification: vi.fn(),
  resetPassword: vi.fn(),
  listSessions: vi.fn(),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('./auth-client', () => ({
  authClient: {
    signUp: { email: mocks.signUp },
    signIn: { email: mocks.signIn },
    requestPasswordReset: mocks.requestReset,
    sendVerificationEmail: mocks.sendVerification,
    resetPassword: mocks.resetPassword,
    listSessions: mocks.listSessions,
    revokeSession: mocks.revokeSession,
    revokeOtherSessions: mocks.revokeOtherSessions,
    signOut: mocks.signOut,
  },
}))

import { AuthPanel, ResetPasswordScreen } from './AuthPanel'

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
    mocks.requestReset.mockResolvedValue({ data: {}, error: null })
    mocks.sendVerification.mockResolvedValue({ data: {}, error: null })
    mocks.resetPassword.mockResolvedValue({ data: {}, error: null })
    mocks.listSessions.mockResolvedValue({ data: [], error: null })
    mocks.revokeSession.mockResolvedValue({ data: {}, error: null })
    mocks.revokeOtherSessions.mockResolvedValue({ data: {}, error: null })
    mocks.signOut.mockResolvedValue({ data: {}, error: null })
  })

  it('registers and shows the same verification instruction after success', async () => {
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
      callbackURL: '/',
    })
    expect(screen.getByText('Check your email to verify your account before signing in.')).toBeTruthy()
  })

  it('offers verification resend when sign-in is forbidden', async () => {
    mocks.signIn.mockResolvedValue({ data: null, error: { status: 403 } })
    const user = userEvent.setup()
    render(<AuthPanel {...panelProps} />)

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('button', { name: 'Resend verification' })).toBeTruthy()
  })

  it('uses an enumeration-safe forgot-password message', async () => {
    const user = userEvent.setup()
    render(<AuthPanel {...panelProps} initialMode="forgot" />)

    await user.type(screen.getByLabelText('Email'), 'unknown@example.com')
    await user.click(screen.getByRole('button', { name: 'Send reset email' }))

    expect(screen.getByText('If an account uses that email, a password reset message is on its way.')).toBeTruthy()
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

  it('submits matching reset passwords and removes the token from browser history', async () => {
    window.history.replaceState({}, '', '/reset-password?token=private-token')
    const replaceState = vi.spyOn(window.history, 'replaceState')
    const user = userEvent.setup()
    render(<ResetPasswordScreen />)

    await user.type(screen.getByLabelText('New password'), 'newpassword123')
    await user.type(screen.getByLabelText('Confirm new password'), 'newpassword123')
    await user.click(screen.getByRole('button', { name: 'Update password' }))

    expect(mocks.resetPassword).toHaveBeenCalledWith({
      newPassword: 'newpassword123',
      token: 'private-token',
    })
    expect(replaceState).toHaveBeenCalledWith({}, '', '/')
    expect(screen.getByText('Password updated. You can now return to NoteApp and sign in.')).toBeTruthy()
  })
})
