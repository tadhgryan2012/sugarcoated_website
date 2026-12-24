import { getPayload } from 'payload'

import { comingEvents } from '@/lib/events'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

/** What is coming up, for the page editor. Anyone can see the same on the site. */
export async function GET() {
  return Response.json(await comingEvents(await getPayload({ config })))
}
