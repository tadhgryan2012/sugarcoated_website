import { getPayload } from 'payload'

import { readSigned } from '@/lib/signed'
import config from '@/payload.config'

// The smallest picture there is, which nobody sees.
const dot = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

/** A newsletter asks for this when it is opened, which is how the site knows that it was. */
export async function GET(req: Request) {
  const { newsletter, reader } = readSigned(req.url) ?? {}
  if (newsletter && reader) {
    try {
      const payload = await getPayload({ config })
      await payload.update({
        collection: 'newsletter-sends',
        where: {
          newsletter: { equals: Number(newsletter) },
          customer: { equals: Number(reader) },
          openedAt: { exists: false },
        },
        data: { openedAt: new Date().toISOString() },
      })
    } catch (error) {
      console.error(error)
    }
  }
  return new Response(new Uint8Array(dot), {
    headers: { 'content-type': 'image/gif', 'cache-control': 'no-store' },
  })
}
