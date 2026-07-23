import { describe, expect, it } from 'bun:test'
import { authEmailContent, createAuthEmailSender, queueAuthEmail, type MailTransport } from './email'

const mailEnv = {
  SMTP_HOST: 'localhost',
  SMTP_PORT: 1025,
  SMTP_SECURE: false,
  SMTP_FROM: 'NoteApp <no-reply@noteapp.local>',
}

describe('authentication email', () => {
  it('builds distinct verification and reset messages', () => {
    expect(authEmailContent('verification', 'https://note.test/verify').subject).toContain('Verify')
    expect(authEmailContent('password-reset', 'https://note.test/reset').subject).toContain('Reset')
  })

  it('escapes URLs before inserting them into HTML', () => {
    const message = authEmailContent(
      'verification',
      'https://note.test/verify?next=\"/><script>alert(1)</script>',
    )

    expect(message.html).not.toContain('<script>')
    expect(message.html).toContain('&quot;')
  })

  it('sends through the supplied SMTP transport without logging message data', async () => {
    const messages: unknown[] = []
    const transport: MailTransport = {
      async sendMail(message) {
        messages.push(message)
      },
    }
    const sender = createAuthEmailSender(mailEnv, transport)

    await sender.send('password-reset', 'person@example.com', 'https://note.test/reset?token=secret')

    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatchObject({
      from: mailEnv.SMTP_FROM,
      to: 'person@example.com',
      subject: 'Reset your NoteApp password',
    })
  })

  it('reports only a generic asynchronous delivery failure', async () => {
    const reports: string[] = []
    queueAuthEmail(Promise.reject(new Error('token-and-address')), (message) => reports.push(message))
    await Bun.sleep(0)

    expect(reports).toEqual(['Authentication email delivery failed.'])
  })
})
