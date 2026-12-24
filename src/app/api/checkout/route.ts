import { getPayload } from 'payload'

import { ShopError } from '@/lib/basket'
import { basketOf } from '@/lib/basketCookie'
import { startCheckout } from '@/lib/checkout'
import { shopAnswer } from '@/lib/shopAnswer'
import { tooMany } from '@/lib/tooMany'
import config from '@/payload.config'

/** Takes the details of who is ordering, and gives the address of the page to pay on. */
export async function POST(req: Request) {
  const payload = await getPayload({ config })
  return shopAnswer(payload, async () => {
    const form = await req.formData()
    if (form.has('code') && tooMany(req, 'code', 40)) {
      throw new ShopError('Too many tries. Please wait ten minutes.')
    }
    return { url: await startCheckout(payload, await basketOf(), form) }
  })
}
