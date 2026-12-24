import { getPayload } from 'payload'

import { FormError, takeEntry } from '@/lib/formEntry'
import config from '@/payload.config'

// How many one visitor may send in ten minutes, so that the inbox cannot be flooded.
const limit = 10
const recent = new Map<string, number[]>()

function tooMany(who: string) {
  const since = Date.now() - 10 * 60_000
  const times = (recent.get(who) ?? []).filter((time) => time > since)
  if (recent.size > 5000) recent.clear()
  recent.set(who, [...times, Date.now()])
  return times.length >= limit
}

const no = (error: string, status: number) => Response.json({ error }, { status })

export async function POST(req: Request) {
  const raw = await req.text()
  if (raw.length > 100_000) return no('That is too much to send.', 413)
  let body: { form?: unknown; answers?: unknown; website?: unknown }
  try {
    body = JSON.parse(raw)
  } catch {
    return no('That could not be read.', 400)
  }
  const { form, answers, website } = body ?? {}
  // A box no person can see. Only a program fills it in, and is told all went well.
  if (website) return Response.json({ ok: true })
  if (typeof form !== 'number' || !answers || typeof answers !== 'object') {
    return no('That could not be read.', 400)
  }
  if (tooMany(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'here')) {
    return no('Too many messages. Please try again in a few minutes.', 429)
  }
  try {
    await takeEntry(await getPayload({ config }), form, answers as Record<string, unknown>)
  } catch (error) {
    if (error instanceof FormError) return no(error.message, 400)
    console.error(error)
    return no('Something went wrong. Please try again, or phone or email us.', 500)
  }
  return Response.json({ ok: true })
}
