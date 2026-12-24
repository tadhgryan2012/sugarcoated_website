import type { Payload } from 'payload'

/** Emails the address set under Email in the admin. Never throws: says whether it was sent. */
export async function tell(
  payload: Payload,
  message: { subject: string; text: string; replyTo?: string },
) {
  if (!process.env.SMTP_HOST) return false
  try {
    const { sendTo } = await payload.findGlobal({ slug: 'form-settings' })
    if (!sendTo) return false
    const subject = message.subject.replace(/[\r\n]+/g, ' ')
    await payload.sendEmail({ ...message, subject, to: sendTo })
    return true
  } catch (error) {
    payload.logger.error({ err: error }, 'An email could not be sent')
    return false
  }
}
