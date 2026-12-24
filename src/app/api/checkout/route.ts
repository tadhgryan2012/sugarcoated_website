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
    // Not everything is paid for, so nothing else would stop someone from booking it all.
    if (tooMany(req, 'checkout', 30)) {
      throw new ShopError('That is a lot at once. Please try again in a few minutes.')
    }
    return { url: await startCheckout(payload, await basketOf(), form) }
  })
}
