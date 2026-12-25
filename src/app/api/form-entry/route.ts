import { getPayload } from 'payload'

import { type Answers, FormError, type Photos, takeEntry } from '@/lib/formEntry'
import { tooMany } from '@/lib/tooMany'
import config from '@/payload.config'

// How many one visitor may send in ten minutes, so that the inbox cannot be flooded.
const limit = 10
const most = 40 * 1024 * 1024
const no = (error: string, status: number) => Response.json({ error }, { status })

export async function POST(req: Request) {
  // Known before any of it is read, so that nothing huge is taken in.
  const size = Number(req.headers.get('content-length') ?? Infinity)
  if (size > most) return no('That is too much to send. Please send fewer or smaller photos.', 413)
  let body: { form?: unknown; answers?: unknown; website?: unknown }
  const photos: Photos = {}
  try {
    const sent = await req.formData()
    const raw = String(sent.get('entry'))
    if (raw.length > 100_000) return no('That is too much to send.', 413)
    body = JSON.parse(raw)
    for (const [name, file] of sent) {
      const question = /^photo-(\d+)$/.exec(name)?.[1]
      if (question && file instanceof File) (photos[question] ??= []).push(file)
    }
  } catch {
    return no('That could not be read.', 400)
  }
  const { form, answers, website } = body ?? {}
  // A box no person can see. Only a program fills it in, and is told all went well.
  if (website) return Response.json({ ok: true })
  if (typeof form !== 'number' || !answers || typeof answers !== 'object') {
    return no('That could not be read.', 400)
  }
  if (tooMany(req, 'form', limit)) {
    return no('Too many messages. Please try again in a few minutes.', 429)
  }
  try {
    await takeEntry(await getPayload({ config }), form, answers as Answers, photos)
  } catch (error) {
    if (error instanceof FormError) return no(error.message, 400)
    console.error(error)
    return no('Something went wrong. Please try again, or phone or email us.', 500)
  }
  return Response.json({ ok: true })
}
