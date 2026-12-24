import type { Payload } from 'payload'

/** What one question was answered with, as it came from the browser. */
export type Answers = Record<string, unknown>

export class FormError extends Error {}

const longest = 5000
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const email = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/

/**
 * Checks an entry against the form's own questions, keeps it, and emails it. Answers are keyed
 * by the question's place on the form.
 */
export async function takeEntry(payload: Payload, formId: number, answers: Answers) {
  const form = await payload.findByID({ collection: 'forms', id: formId, depth: 0 }).catch(() => {
    throw new FormError('That form is no longer there.')
  })

  const lines: { question: string; answer: string }[] = []
  let from = ''
  let replyTo: string | undefined
  for (const [i, question] of (form.fields ?? []).entries()) {
    if (!question.label) continue
    const given = answers[String(i)]
    const type = question.type ?? 'text'
    const options = (question.options ?? '')
      .split('\n')
      .map((option) => option.trim())
      .filter(Boolean)
    let answer: string
    if (type === 'name') {
      const [first, last] = Array.isArray(given) ? given.map(text) : [text(given), '']
      answer = `${first ?? ''} ${last ?? ''}`.trim()
      from ||= answer
    } else if (type === 'checkbox') {
      answer = given ? 'Yes' : ''
    } else if (type === 'checkboxes') {
      const ticked = Array.isArray(given) ? given : [given]
      answer = options.filter((option) => ticked.includes(option)).join(', ')
    } else {
      answer = text(given)
      if (type === 'select' && answer && !options.includes(answer)) answer = ''
      // Most forms ask for the name in an ordinary box.
      if (/^(your )?name$/i.test(question.label)) from ||= answer
    }
    // A form with nothing to pick from cannot insist on an answer.
    const needed = question.required && !(/select|checkboxes/.test(type) && !options.length)
    if (needed && !answer) throw new FormError(`Please answer "${question.label}".`)
    if (answer.length > longest) throw new FormError(`"${question.label}" is too long.`)
    if (type === 'email' && answer) {
      if (!email.test(answer)) throw new FormError('Please check the email address.')
      replyTo ||= answer
    }
    lines.push({ question: question.label, answer })
  }
  if (!lines.some((line) => line.answer)) throw new FormError('Please fill in the form.')

  const entry = await payload.create({
    collection: 'form-entries',
    data: {
      summary: from || replyTo || lines.find((line) => line.answer)!.answer.slice(0, 80),
      form: form.title,
      answers: lines,
      emailed: false,
    },
  })

  // The entry is safe by now: an email that fails does not lose it.
  const { sendTo } = await payload.findGlobal({ slug: 'form-settings' })
  if (sendTo && process.env.SMTP_HOST) {
    try {
      await payload.sendEmail({
        to: sendTo,
        replyTo,
        subject: `${form.title}: ${entry.summary}`.replace(/[\r\n]+/g, ' '),
        text: lines.map((line) => `${line.question}\n${line.answer || '-'}`).join('\n\n'),
      })
      await payload.update({ collection: 'form-entries', id: entry.id, data: { emailed: true } })
    } catch (error) {
      payload.logger.error({ err: error }, 'A form entry was kept but could not be emailed')
    }
  }
  return entry.id
}
