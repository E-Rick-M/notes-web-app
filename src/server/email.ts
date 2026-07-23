import nodemailer from 'nodemailer'
import type { ServerEnv } from './env'

type AuthEmailKind = 'verification' | 'password-reset'

interface MailMessage {
  from: string
  to: string
  subject: string
  text: string
  html: string
}

export interface MailTransport {
  sendMail(message: MailMessage): Promise<unknown>
}

export interface AuthEmailSender {
  send(kind: AuthEmailKind, recipient: string, url: string): Promise<void>
}

export function createAuthEmailSender(
  env: Pick<
    ServerEnv,
    | 'SMTP_HOST'
    | 'SMTP_PORT'
    | 'SMTP_SECURE'
    | 'SMTP_FROM'
    | 'SMTP_USER'
    | 'SMTP_PASSWORD'
  >,
  suppliedTransport?: MailTransport,
): AuthEmailSender {
  const transport =
    suppliedTransport ??
    nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      ...(env.SMTP_USER === undefined
        ? {}
        : {
            auth: {
              user: env.SMTP_USER,
              pass: env.SMTP_PASSWORD,
            },
          }),
    })

  return {
    async send(kind, recipient, url) {
      const content = authEmailContent(kind, url)
      await transport.sendMail({
        from: env.SMTP_FROM,
        to: recipient,
        ...content,
      })
    },
  }
}

export function queueAuthEmail(task: Promise<void>, report = console.error): void {
  void task.catch(() => report('Authentication email delivery failed.'))
}

export function authEmailContent(kind: AuthEmailKind, url: string) {
  const verification = kind === 'verification'
  const subject = verification ? 'Verify your NoteApp email' : 'Reset your NoteApp password'
  const action = verification ? 'Verify email' : 'Reset password'
  const introduction = verification
    ? 'Confirm this email address to finish creating your NoteApp account.'
    : 'A password reset was requested for your NoteApp account.'
  const safeUrl = escapeHtml(url)

  return {
    subject,
    text: `${introduction}\n\n${action}: ${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>${introduction}</p><p><a href="${safeUrl}">${action}</a></p><p>If you did not request this, you can ignore this email.</p>`,
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
