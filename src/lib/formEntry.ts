import type { Payload } from 'payload'

import { contactOf, mostPhotos } from './enquiry'
import { tell } from './notify'
import { remake } from './pictures'

/** What one question was answered with, as it came from the browser. */
export type Answers = Record<string, unknown>
/** The files for each question that asks for photos. */
export type Photos = Record<string, File[]>
type Made = Exclude<Awaited<ReturnType<typeof remake>>, string>

export class FormError extends Error {}

const longest = 5000
// In a day. Far more than there are enquiries: it stops someone from filling the disk.
const mostWithPhotos = 200
// What nearly every mail server takes.
const mostAttached = 10 * 1024 * 1024
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const email = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/

async function photosFrom(files: File[], question: string) {
  const made: Made[] = []
  // One at a time, as a large photo takes a lot of memory.
  for (const file of files) {
    const photo = await remake(file)
    if (photo === 'too large') throw new FormError(`A photo for "${question}" is too large.`)
    if (photo === 'not a picture') {
      throw new FormError(`"${file.name}" is not a photo that can be opened. Please try another.`)
    }
    made.push(photo)
  }
  return made
}

/**
 * Checks an entry against the form's own questions, keeps it, and emails it. Answers are keyed
 * by the question's place on the form.
 */
export async function takeEntry(
  payload: Payload,
  formId: number,
  answers: Answers,
  photos: Photos = {},
) {
  const form = await payload.findByID({ collection: 'forms', id: formId, depth: 0 }).catch(() => {
    throw new FormError('That form is no longer there.')
  })

  const lines: { question: string; answer: string }[] = []
  let from = ''
  let replyTo: string | undefined
  const sent: { files: File[]; question: string }[] = []
  for (const [i, question] of (form.fields ?? []).entries()) {
    if (!question.label) continue
    const given = answers[String(i)]
    const type = question.type ?? 'text'
    const options = (question.options ?? '')
      .split('\n')
      .map((option) => option.trim())
      .filter(Boolean)
    let answer: string
    if (type === 'photos') {
      const files = (photos[String(i)] ?? []).filter((file) => file.size)
      if (files.length > mostPhotos) {
        throw new FormError(`Please send no more than ${mostPhotos} photos.`)
      }
      if (files.length) sent.push({ files, question: question.label })
      answer = files.length ? `${files.length} ${files.length > 1 ? 'photos' : 'photo'}` : ''
    } else if (type === 'name') {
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

  if (sent.length) {
    const since = new Date(Date.now() - 86_400_000).toISOString()
    const { totalDocs } = await payload.count({
      collection: 'form-entries',
      where: { withPhotos: { equals: true }, createdAt: { greater_than: since } },
    })
    if (totalDocs >= mostWithPhotos) {
      throw new FormError('Photos cannot be sent at the moment. Please send it without them.')
    }
  }
  // All of them are checked before any is kept.
  const made: Made[] = []
  for (const { files, question } of sent) made.push(...(await photosFrom(files, question)))
  const pictures: number[] = []
  for (const file of made) {
    pictures.push((await payload.create({ collection: 'private-files', data: {}, file })).id)
  }

  const entry = await payload.create({
    collection: 'form-entries',
    data: {
      summary:
        from ||
        contactOf(lines).name ||
        replyTo ||
        lines.find((line) => line.answer)!.answer.slice(0, 80),
      form: form.title,
      answers: lines,
      pictures,
      withPhotos: pictures.length > 0,
      emailed: false,
    },
  })

  // The entry is safe by now: an email that fails does not lose it.
  const attached = made.reduce((sum, { size }) => sum + size, 0) <= mostAttached
  const emailed = await tell(payload, {
    replyTo,
    subject: `${form.title}: ${entry.summary}`,
    text:
      lines.map((line) => `${line.question}\n${line.answer || '-'}`).join('\n\n') +
      (attached ? '' : '\n\nThe photos are too large to email. They are under Enquiries.'),
    attachments: attached
      ? made.map(({ data, name }) => ({ content: data, filename: name }))
      : undefined,
  })
  if (emailed) {
    await payload.update({ collection: 'form-entries', id: entry.id, data: { emailed: true } })
  }
  return entry.id
}
