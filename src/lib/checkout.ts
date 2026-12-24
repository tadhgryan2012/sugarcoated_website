import { randomBytes } from 'crypto'
import type { Payload } from 'payload'

import type { Checkout } from '@/payload-types'

import { type OrderToMake, quote, shortage, ShopError, sweepBaskets } from './basket'
import { readCode } from './codes'
import { completeCheckout, recordSession, tellAbout } from './payments'
import { holdMinutes } from './places'
import { siteAddress, stripeFor } from './stripe'
import { hold, together } from './transaction'

export type Person = { name: string; email: string; phone?: string }

const email = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/
const mostWaiting = 200

const drop = (payload: Payload, token: string) =>
  payload.delete({
    collection: 'checkouts',
    where: { token: { equals: token }, made: { exists: false } },
  })

/** Everything that is paid for together. */
const partsOf = async (payload: Payload, token: string) =>
  (
    await payload.find({
      collection: 'checkouts',
      where: { token: { equals: token } },
      sort: 'id',
      depth: 0,
      pagination: false,
    })
  ).docs

/**
 * Lets go of a payment that was started. Gives its token if it was paid after all, or if the bank
 * still has to confirm it.
 */
async function letGo(payload: Payload, checkout: Checkout) {
  const stripe = await stripeFor(payload)
  if (stripe && checkout.stripeSession) {
    try {
      await stripe.checkout.sessions.expire(checkout.stripeSession)
    } catch {
      const found = await settle(payload, checkout).catch((error) => {
        // From a Stripe account that is no longer connected.
        if (error?.code === 'resource_missing') return { order: undefined, state: 'gone' }
        throw error
      })
      if (found.order || found.state === 'complete') return checkout.token
    }
  }
  await drop(payload, checkout.token)
}

/** Starts paying for a basket. Gives the address to go to next: Stripe, or the finished order. */
export async function startCheckout(
  payload: Payload,
  basket: string,
  form: FormData,
): Promise<string> {
  const text = (name: string, most = 200) => {
    const value = form.get(name)
    const words = typeof value === 'string' ? value.trim() : ''
    if (words.length > most) throw new ShopError('One of your answers is too long.')
    return words
  }
  const codes = form.getAll('code').map((code) => String(code).slice(0, 100))
  // They came back from the payment page and are trying again.
  const [before] = (
    await payload.find({
      collection: 'checkouts',
      where: { basket: { equals: basket }, made: { exists: false } },
      limit: 1,
      depth: 0,
    })
  ).docs
  const paid = before && (await letGo(payload, before))
  if (paid) return `/shop/thanks/${paid}`

  const found = await quote(payload, basket, codes)
  if (!found.lines.length && !found.problems.length) throw new ShopError('Your basket is empty.')
  const [problem] = found.problems
  if (problem) throw new ShopError(`${problem.name}: ${problem.words}`)
  if (found.codeProblems.length) throw new ShopError(found.codeProblems[0])
  const stripe = await stripeFor(payload)
  if (found.card && !stripe) {
    throw new ShopError('Card payments are not set up yet. Please contact Lisa.')
  }
  // What was agreed to on the page is what is charged.
  if (text('card') && Number(text('card')) !== found.card) {
    throw new ShopError('The price has changed. Please reload the page and look again.')
  }

  const kinds = found.lines.map(({ line }) => line.product.sells ?? 'item')
  const person: Person = {
    name: text('name'),
    email: text('email').toLowerCase(),
    phone: text('phone', 40) || undefined,
  }
  if (!person.name) throw new ShopError('Please type your name.')
  if (!email.test(person.email)) throw new ShopError('Please check your email address.')
  if (!person.phone && kinds.some((kind) => kind === 'item' || kind === 'class')) {
    throw new ShopError('Please type your phone number.')
  }
  const delivers = found.lines.some(({ line }) => line.order.handover === 'deliver')
  const address = delivers ? text('address', 500) : ''
  if (delivers && !address) throw new ShopError('Please type the delivery address.')
  if (!text('terms')) throw new ShopError('Please accept the terms and conditions.')
  if (found.card > 0 && found.card < 50) {
    throw new ShopError('That is too little to pay by card. Please contact Lisa.')
  }

  const waiting = await payload.count({
    collection: 'checkouts',
    where: { made: { exists: false } },
  })
  if (waiting.totalDocs >= mostWaiting) {
    await sweepCheckouts(payload)
    throw new ShopError('The shop is very busy. Please try again in a few minutes.')
  }

  const token = randomBytes(24).toString('base64url')
  const make = async (req: Parameters<typeof hold>[1]) => {
    // Someone else may have the same gift card, or this may be a second press of the button.
    await hold(payload, req, 'gift-cards')
    await hold(payload, req, `basket-${basket}`)
    const ids = found.lines.map(({ item }) => item)
    const where = { id: { in: ids } }
    if ((await payload.count({ collection: 'basket-items', where, req })).totalDocs < ids.length) {
      throw new ShopError('Your basket has changed. Please reload the page and look again.')
    }
    for (const { code, amount } of found.gifts) {
      const card = await readCode(payload, code, undefined, req)
      if (typeof card === 'string' || card.kind !== 'gift' || card.left < amount) {
        throw new ShopError('A gift card is being used somewhere else at this moment.')
      }
    }
    // Again, now that nobody else can book at the same moment, and for all of it together.
    const wanted = new Map<string, number>()
    for (const { line } of found.lines) {
      const key = `${line.product.id} ${line.order.session ?? ''}`
      wanted.set(key, (wanted.get(key) ?? 0) + line.quantity)
      const short = await shortage(payload, line, { mine: basket, wanted: wanted.get(key) })
      if (short) throw new ShopError(`${line.order.title}: ${short}`)
    }
    const made: number[] = []
    for (const { item, line, pictures, extras, card, gifts } of found.lines) {
      const order: OrderToMake = {
        ...line.order,
        extras,
        ...(line.order.handover === 'deliver' && { address }),
      }
      const { id } = await payload.create({
        collection: 'checkouts',
        data: {
          ...{ token, basket, item, pictures, order, person, card },
          product: line.product.id,
          session: line.order.session,
          quantity: line.quantity,
          gifts: gifts.length ? gifts : undefined,
          gift: line.gift,
        },
        depth: 0,
        req,
      })
      made.push(id)
    }
    return made
  }

  if (!found.card || !stripe) {
    // Nothing for Stripe to take: it is free, paid on the day, or covered by a gift card.
    const orders = await together(payload, undefined, async (req) => {
      await make(req)
      return completeCheckout(payload, token, null, req)
    })
    await tellAbout(payload, orders, 0, token)
    return `/shop/thanks/${token}`
  }

  const ids = await together(payload, undefined, make)
  try {
    // Someone else may have started at the same moment: those who came first go first.
    for (const [i, { line }] of found.lines.entries()) {
      const short = await shortage(payload, line, { upTo: ids[i] })
      if (short)
        throw new ShopError(found.lines.length > 1 ? `${line.order.title}: ${short}` : short)
    }
    const site = siteAddress()
    const deposit = found.lines.some(({ line }) => line.order.deposit) ? 'Deposit: ' : ''
    const titles = found.lines.map(({ line }) => line.order.title).join(', ')
    const page = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: person.email,
      expires_at: Math.floor(Date.now() / 1000) + holdMinutes * 60,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: found.card,
            product_data: { name: `${deposit}${titles}`.slice(0, 250) },
          },
        },
      ],
      metadata: { checkout: token },
      success_url: `${site}/shop/thanks/${token}`,
      cancel_url: `${site}/api/checkout/cancel?checkout=${token}`,
    })
    await payload.update({
      collection: 'checkouts',
      where: { token: { equals: token } },
      data: { stripeSession: page.id },
    })
    return page.url!
  } catch (error) {
    await drop(payload, token)
    throw error
  }
}

export async function checkoutByToken(payload: Payload, token: string) {
  return /^[\w-]{32}$/.test(token) ? (await partsOf(payload, token)).at(0) : undefined
}

/** Asks Stripe whether it was paid. Gives the first order if so, and how it stands otherwise. */
export async function settle(
  payload: Payload,
  checkout: Checkout,
): Promise<{ order?: number; state?: string }> {
  if (checkout.made) return { order: checkout.made as number }
  const stripe = await stripeFor(payload)
  if (!stripe || !checkout.stripeSession) return { state: 'unknown' }
  const session = await stripe.checkout.sessions.retrieve(checkout.stripeSession)
  await recordSession(payload, session)
  const [after] = await partsOf(payload, checkout.token)
  return after?.made ? { order: after.made as number } : { state: session.status ?? 'unknown' }
}

/** The customer went back without paying: lets go of what was held. Gives where to send them. */
export async function cancelCheckout(payload: Payload, token: string): Promise<string> {
  const checkout = await checkoutByToken(payload, token)
  if (!checkout) return '/basket'
  const paid = checkout.made
    ? token
    : await letGo(payload, checkout).catch((error) => {
        payload.logger.error({ err: error }, 'Stripe could not be asked about a payment')
        return undefined
      })
  return paid ? `/shop/thanks/${paid}` : '/basket'
}

/** Records what was paid without us being told, and removes what never was. */
export async function sweepCheckouts(payload: Payload) {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
  const { docs } = await payload.find({
    collection: 'checkouts',
    where: { made: { exists: false }, createdAt: { less_than: ago(holdMinutes + 4) } },
    depth: 0,
    pagination: false,
  })
  for (const checkout of new Map(docs.map((doc) => [doc.token, doc])).values()) {
    try {
      if (!checkout.stripeSession) await drop(payload, checkout.token)
      else if ((await settle(payload, checkout)).state === 'expired') {
        await drop(payload, checkout.token)
      }
    } catch (error) {
      // From a Stripe account that is no longer connected, for example.
      if (checkout.createdAt < ago(30 * 24 * 60)) await drop(payload, checkout.token)
      else payload.logger.error({ err: error }, 'A checkout could not be looked up')
    }
  }
  // The order has it all by now.
  await payload.delete({
    collection: 'checkouts',
    where: { made: { exists: true }, createdAt: { less_than: ago(30 * 24 * 60) } },
  })
  await sweepBaskets(payload)
}
