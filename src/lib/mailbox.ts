import nodemailer from 'nodemailer'
import type { EmailAdapter, Payload, SendEmailOptions } from 'payload'

/** The email account that the site sends from. */
type Mailbox = { host: string; port: number; user?: string; pass?: string; address: string }

const siteName = 'Sugarcoated by Lisa website'
const settings = (payload: Payload) =>
  payload.findGlobal({ slug: 'form-settings', depth: 0, overrideAccess: true })

/** The one set in the admin or, failing that, in .env. Nothing if there is none. */
export async function mailbox(payload: Payload): Promise<Mailbox | null> {
  const { mailAddress, mailServer, mailPort, mailUser, mailPassword } = await settings(payload)
  if (mailAddress && mailServer && mailPassword) {
    return {
      host: mailServer,
      port: mailPort || 465,
      user: mailUser || mailAddress,
      pass: payload.decrypt(mailPassword),
      address: mailAddress,
    }
  }
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env
  if (!SMTP_HOST) return null
  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    user: SMTP_USER,
    pass: SMTP_PASS,
    address: EMAIL_FROM || SMTP_USER || '',
  }
}

export const canEmail = async (payload: Payload) => Boolean(await mailbox(payload))

const local = (host: string) => ['localhost', '127.0.0.1'].includes(host)

function send({ host, port, user, pass, address }: Mailbox, message: SendEmailOptions) {
  return nodemailer
    .createTransport({
      host,
      port,
      secure: port === 465,
      // The password never goes over the internet unprotected.
      requireTLS: Boolean(user) && !local(host),
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    })
    .sendMail({ from: { name: siteName, address }, ...message })
}

/** Looks up the account for each email, so that a new one is used at once. */
export const emailAdapter: EmailAdapter = ({ payload }) => ({
  name: 'mailbox',
  defaultFromAddress: '',
  defaultFromName: siteName,
  sendEmail: async (message) => {
    const from = await mailbox(payload)
    if (from) return send(from, message)
    payload.logger.info(`Not sent, there is no email account: ${message.subject}`)
  },
})

type Typed = { address?: unknown; password?: unknown; server?: unknown; user?: unknown }

/**
 * Tries an account by sending an email from it to itself, and keeps it if that works. The
 * password is kept encrypted. Gives a message if it cannot be used.
 */
export async function connectMailbox(payload: Payload, typed: Typed): Promise<string | null> {
  const text = (value: unknown) => String(value ?? '').trim()
  const address = text(typed.address)
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address)) {
    return 'Please check the email address.'
  }
  const gmail = /@(gmail|googlemail)\.com$/i.test(address)
  const [, host, port] =
    /^([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(gmail ? 'smtp.gmail.com' : text(typed.server)) ?? []
  if (!host) return 'Please fill in the outgoing mail server, for example mail.example.ie.'
  // Google shows its app passwords with spaces that are not part of them.
  const google = host.toLowerCase() === 'smtp.gmail.com'
  const pass = google ? text(typed.password).replace(/\s/g, '') : String(typed.password ?? '')
  if (!pass) return 'Please fill in the password.'
  const user = gmail ? '' : text(typed.user)

  for (const each of port ? [Number(port)] : [465, 587]) {
    try {
      await send(
        { host, port: each, user: user || address, pass, address },
        {
          to: address,
          subject: 'Your website can send emails now',
          text: 'This was sent by your website to check that its email account works. You do not have to do anything.',
        },
      )
    } catch (error) {
      const { code, message } = error as { code?: string; message?: string }
      // Not the error itself, which can hold what was typed.
      payload.logger.warn(`The email account did not work (${host}:${each}): ${code}`)
      if (code === 'EAUTH') {
        return google
          ? 'Google did not accept that. Use an app password, not your usual one, as explained below.'
          : 'The mail server did not accept that address and password.'
      }
      if (code === 'EENVELOPE' || code === 'EMESSAGE') {
        return `The mail server would not send from that address. It said: ${message}`
      }
      continue
    }
    await payload.updateGlobal({
      slug: 'form-settings',
      data: {
        mailAddress: address,
        mailServer: host,
        mailPort: each,
        mailUser: user || null,
        mailPassword: payload.encrypt(pass),
      },
    })
    return null
  }
  return `The mail server ${host} could not be reached. Please check its name.`
}

export async function disconnectMailbox(payload: Payload) {
  const data = {
    mailAddress: null,
    mailServer: null,
    mailPort: null,
    mailUser: null,
    mailPassword: null,
  }
  await payload.updateGlobal({ slug: 'form-settings', data })
}
