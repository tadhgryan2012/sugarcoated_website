import { getPayload } from 'payload'

import { customerFor } from '@/lib/customers'
import { tooMany } from '@/lib/tooMany'
import config from '@/payload.config'

const no = (error: string, status: number) => Response.json({ error }, { status })

/** Signs someone up for the newsletter. It never tells whether they were known already. */
export async function POST(req: Request) {
  const { email, website } = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
  // A box no person can see. Only a program fills it in, and is told all went well.
  if (website) return Response.json({ ok: true })
  const address = typeof email === 'string' ? email.trim() : ''
  if (address.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(address)) {
    return no('Please type your email address.', 400)
  }
  if (tooMany(req, 'newsletter', 10)) return no('Please try again in a few minutes.', 429)
  try {
    const payload = await getPayload({ config })
    const id = await customerFor(payload, { email: address })
    await payload.update({ collection: 'customers', id, data: { newsletter: true } })
  } catch (error) {
    console.error(error)
    return no('Something went wrong. Please try again.', 500)
  }
  return Response.json({ ok: true })
}
