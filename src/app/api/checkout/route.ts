import { getPayload } from 'payload'

import { ShopError, startCheckout } from '@/lib/checkout'
import config from '@/payload.config'

/** Takes what was filled in on a product, and gives the address of the page to pay on. */
export async function POST(req: Request) {
  const payload = await getPayload({ config })
  try {
    return Response.json({ url: await startCheckout(payload, await req.formData()) })
  } catch (error) {
    if (error instanceof ShopError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    payload.logger.error({ err: error }, 'Something in the shop could not be ordered')
    const message = 'The payment page could not be opened. Please try again, or contact Lisa.'
    return Response.json({ error: message }, { status: 500 })
  }
}
