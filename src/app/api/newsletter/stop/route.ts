import { getPayload } from 'payload'

import { readSigned } from '@/lib/signed'
import config from '@/payload.config'

const to = (path: string) => new Response(null, { status: 303, headers: { location: path } })

/** Looking at the address does nothing: programs that check emails for viruses do that too. */
export const GET = (req: Request) => to(`/newsletter/stop${new URL(req.url).search}`)

/** Takes someone off the newsletter, from the page or from the button of their email program. */
export async function POST(req: Request) {
  const { person } = readSigned(req.url) ?? {}
  if (!person) return new Response('This link does not work.', { status: 400 })
  const payload = await getPayload({ config })
  await payload.update({
    collection: 'customers',
    where: { id: { equals: Number(person) } },
    data: { newsletter: false },
  })
  const form = await req.formData().catch(() => null)
  if (form?.get('List-Unsubscribe')) return new Response('Done')
  return to('/newsletter/stop?done=1')
}
