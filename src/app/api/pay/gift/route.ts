import { getPayload } from 'payload'

import { payByGift, PayError } from '@/lib/payments'
import { siteAddress } from '@/lib/stripe'
import { tooMany } from '@/lib/tooMany'
import config from '@/payload.config'

/** Pays for an order with a gift card. */
export async function POST(req: Request) {
  const form = await req.formData()
  const token = String(form.get('token'))
  const page = `${siteAddress()}/pay/${encodeURIComponent(token)}`
  // Nobody can go through codes to find one that works.
  if (tooMany(req, 'code', 40)) return Response.redirect(`${page}?problem=often`, 303)

  const payload = await getPayload({ config })
  try {
    await payByGift(payload, token, String(form.get('code') ?? '').slice(0, 100))
    return Response.redirect(`${page}?back=1`, 303)
  } catch (error) {
    if (!(error instanceof PayError)) {
      payload.logger.error({ err: error }, 'A gift card could not be used')
    }
    const problem = error instanceof PayError ? error.problem : 'card'
    return Response.redirect(`${page}?problem=${problem}`, 303)
  }
}
