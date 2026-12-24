import { getPayload } from 'payload'

import { cancelCheckout } from '@/lib/checkout'
import { siteAddress } from '@/lib/stripe'
import config from '@/payload.config'

/** Where Stripe sends someone who goes back without paying. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('checkout') ?? ''
  const payload = await getPayload({ config })
  return Response.redirect(`${siteAddress()}${await cancelCheckout(payload, token)}`, 303)
}
