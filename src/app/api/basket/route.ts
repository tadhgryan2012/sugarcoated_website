import { getPayload } from 'payload'

import { addToBasket, countItems, removeItem, ShopError, showBasket } from '@/lib/basket'
import { basketOf, openBasket } from '@/lib/basketCookie'
import { shopAnswer } from '@/lib/shopAnswer'
import { tooMany } from '@/lib/tooMany'
import config from '@/payload.config'

/** How many things are in it. */
export async function GET() {
  const payload = await getPayload({ config })
  return shopAnswer(payload, async () => ({ count: await countItems(payload, await basketOf()) }))
}

/** Puts something in it. */
export async function POST(req: Request) {
  const payload = await getPayload({ config })
  return shopAnswer(payload, async () => {
    if (tooMany(req, 'basket', 60)) {
      throw new ShopError('That is a lot at once. Please try again in a few minutes.')
    }
    await addToBasket(payload, await openBasket(), await req.formData())
    return { ok: true }
  })
}

/** Takes something out, or tries a code. Gives the basket as it is then. */
export async function PUT(req: Request) {
  const payload = await getPayload({ config })
  return shopAnswer(payload, async () => {
    const body = (await req.json().catch(() => null)) as { remove?: unknown; codes?: unknown }
    const basket = await basketOf()
    const codes = Array.isArray(body?.codes) ? body.codes.map((c) => String(c).slice(0, 100)) : []
    // Nobody can go through codes to find one that works.
    if (codes.length && tooMany(req, 'code', 40)) {
      throw new ShopError('Too many tries. Please wait ten minutes.')
    }
    if (typeof body?.remove === 'number') await removeItem(payload, basket, body.remove)
    return showBasket(payload, basket, codes)
  })
}
