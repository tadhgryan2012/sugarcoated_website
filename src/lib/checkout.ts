import { randomBytes } from 'crypto'
import type { Payload } from 'payload'
import sharp from 'sharp'

import type { Checkout, Order, Product } from '@/payload-types'

import { day, showDay, todayInIreland } from './orders'
import { recordSession } from './payments'
import { holdMinutes, left } from './places'
import { addressOf, basket, type Chosen, comingSessions, inShop, missing, openDays } from './shop'
import { siteAddress, stripeFor } from './stripe'

/** A reason something cannot be ordered, in words for the customer. */
export class ShopError extends Error {}

export type Person = { name: string; email: string; phone?: string }

const email = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/
const biggest = 15 * 1024 * 1024
// Far more than a bakery has at once. Stops someone from filling the disk.
const mostWaiting = 100

/** Made again as an ordinary picture, whatever was sent. */
async function picture(file: File, question: string) {
  if (file.size > biggest) throw new ShopError(`The picture for "${question}" is too large.`)
  try {
    const data = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize(3000, 3000, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer()
    const name = `customer-${randomBytes(8).toString('hex')}.jpg`
    return { data, name, mimetype: 'image/jpeg', size: data.length }
  } catch {
    throw new ShopError(`The file for "${question}" is not a picture that can be opened.`)
  }
}

/** Checks everything that was filled in. The price is worked out here, not taken from the page. */
async function read(payload: Payload, form: FormData) {
  const text = (name: string, most = 200) => {
    const value = form.get(name)
    const words = typeof value === 'string' ? value.trim() : ''
    if (words.length > most) throw new ShopError('One of your answers is too long.')
    return words
  }
  const id = Number(text('product'))
  const product = Number.isInteger(id)
    ? await payload.findByID({ collection: 'products', id, depth: 0, disableErrors: true })
    : null
  if (!product || !inShop(product) || product.sells === 'ask' || missing(product)) {
    throw new ShopError('This cannot be ordered at the moment.')
  }
  const kind = product.sells ?? 'item'
  const today = todayInIreland()

  const quantity = kind === 'download' ? 1 : Number(text('quantity') || 1)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new ShopError('Please check how many you want.')
  }

  const chosen: Chosen = {}
  const lines: string[] = []
  const files: { file: File; label: string }[] = []
  for (const choice of product.choices ?? []) {
    const name = `choice-${choice.id}`
    const label = choice.label!
    const required = () => {
      if (choice.required) throw new ShopError(`Please answer "${label}".`)
    }
    if (choice.type === 'picture') {
      const file = form.get(name)
      if (file instanceof File && file.size) files.push({ file, label })
      else required()
      continue
    }
    const answer = text(name, choice.type === 'text' ? 3000 : 300)
    if (choice.type === 'pick') {
      const option = choice.options?.find((item) => item.id === answer)
      if (option) {
        chosen[choice.id!] = answer
        lines.push(`${label}: ${option.label}`)
      } else if (choice.options?.length) required()
    } else if (choice.type === 'tick') {
      if (answer) {
        chosen[choice.id!] = answer
        lines.push(label)
      }
    } else if (answer) lines.push(`${label}: ${answer}`)
    else required()
  }

  let due: { dueDate?: string; dueTime?: string | null; session?: string } = {}
  let handover: Order['handover'] = kind === 'class' ? 'attend' : 'collect'
  if (kind === 'item' && text('handover') === 'deliver' && typeof product.delivery === 'number') {
    handover = 'deliver'
  }
  const address = handover === 'deliver' ? text('address', 500) : ''
  if (handover === 'deliver' && !address) throw new ShopError('Please type the delivery address.')
  if (kind === 'class') {
    const session = comingSessions(product, today).find((item) => item.id === text('session'))
    if (!session) throw new ShopError('Please choose a date.')
    due = { dueDate: session.date, dueTime: session.time, session: session.id! }
  }
  if (kind === 'item' && product.when !== 'none') {
    const { closed } = await payload.findGlobal({ slug: 'shop-settings' })
    const date = text('date')
    const open = openDays(product, closed ?? [], today, handover as 'collect' | 'deliver')
    if (!open.includes(date)) throw new ShopError('Please choose a day.')
    due = { dueDate: `${date}T12:00:00.000Z` }
  }

  const person: Person = {
    name: text('name'),
    email: text('email').toLowerCase(),
    phone: text('phone', 40) || undefined,
  }
  if (!person.name) throw new ShopError('Please type your name.')
  if (!email.test(person.email)) throw new ShopError('Please check your email address.')
  if (kind !== 'download' && !person.phone) throw new ShopError('Please type your phone number.')
  if (!text('terms')) throw new ShopError('Please accept the terms and conditions.')

  const sum = basket(product, chosen, quantity, handover === 'deliver')
  const order = {
    title: `${quantity > 1 && kind !== 'class' ? `${quantity} × ` : ''}${product.name}`,
    kind: kind === 'class' ? ('class' as const) : ('product' as const),
    ...due,
    ...(kind === 'class' && { quantity }),
    handover,
    ...(address && { address }),
    chosen: lines.join('\n') || undefined,
    price: sum.price,
    extras: sum.extras,
    deposit: sum.deposit,
    // There is nothing left to do for a download.
    progress: kind === 'download' ? ('finished' as const) : ('agreed' as const),
  }
  return { product, quantity, person, order, files, now: sum.now }
}

export type OrderToMake = Awaited<ReturnType<typeof read>>['order']

const drop = async (payload: Payload, { id, pictures }: Checkout) => {
  if (pictures?.length) {
    const ids = pictures.map((item) => (typeof item === 'object' ? item.id : item))
    await payload.delete({ collection: 'private-files', where: { id: { in: ids } } })
  }
  await payload.delete({ collection: 'checkouts', id })
}

const soldOut = (product: Product, still: number) =>
  new ShopError(
    still > 0
      ? `Only ${still} ${product.sells === 'class' ? (still === 1 ? 'place is' : 'places are') : 'are'} left.`
      : product.sells === 'class'
        ? 'Sorry, that date is full. Someone may be paying for the last place: try again in half an hour.'
        : 'Sorry, this is sold out.',
  )

/** Starts paying for something in the shop. Gives the address of the Stripe page. */
export async function startCheckout(payload: Payload, form: FormData): Promise<string> {
  const { product, quantity, person, order, files, now } = await read(payload, form)
  const stripe = await stripeFor(payload)
  if (!stripe) throw new ShopError('Card payments are not set up yet. Please contact Lisa.')

  const waiting = await payload.count({
    collection: 'checkouts',
    where: { made: { exists: false } },
  })
  if (waiting.totalDocs >= mostWaiting) {
    await sweepCheckouts(payload)
    throw new ShopError('The shop is very busy. Please try again in a few minutes.')
  }

  const session = 'session' in order ? order.session : undefined
  const before = await left(payload, product, session)
  if (before !== null && before < quantity) throw soldOut(product, before)

  const pictures = await Promise.all(files.map(({ file, label }) => picture(file, label)))
  const token = randomBytes(24).toString('base64url')
  let checkout = await payload.create({
    collection: 'checkouts',
    data: { token, product: product.id, session, quantity, order, person },
    depth: 0,
  })
  try {
    // Someone else may have started at the same moment: those who came first go first.
    const still = await left(payload, product, session, checkout.id)
    if (still !== null && still < 0) throw soldOut(product, still + quantity)

    if (pictures.length) {
      const kept = []
      for (const file of pictures) {
        kept.push((await payload.create({ collection: 'private-files', data: {}, file })).id)
      }
      checkout = await payload.update({
        collection: 'checkouts',
        id: checkout.id,
        data: { pictures: kept },
        depth: 0,
      })
    }

    const site = siteAddress()
    const due = day(order.dueDate)
    const page = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: person.email,
      expires_at: Math.floor(Date.now() / 1000) + holdMinutes * 60,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: Math.round(now * 100),
            product_data: {
              name: `${order.deposit ? 'Deposit: ' : ''}${order.title}${due ? `, ${showDay(due)}` : ''}`,
            },
          },
        },
      ],
      metadata: { checkout: String(checkout.id) },
      success_url: `${site}/shop/thanks/${token}`,
      cancel_url: `${site}/api/checkout/cancel?checkout=${token}`,
    })
    await payload.update({
      collection: 'checkouts',
      id: checkout.id,
      data: { stripeSession: page.id },
    })
    return page.url!
  } catch (error) {
    await drop(payload, checkout)
    throw error
  }
}

export async function checkoutByToken(payload: Payload, token: string) {
  if (!/^[\w-]{32}$/.test(token)) return undefined
  const where = { token: { equals: token } }
  return (await payload.find({ collection: 'checkouts', where, limit: 1, depth: 0 })).docs[0]
}

/** Asks Stripe whether it was paid. Gives the order if so, and how it stands otherwise. */
export async function settle(payload: Payload, checkout: Checkout) {
  if (checkout.made) return { order: checkout.made as number }
  const stripe = await stripeFor(payload)
  if (!stripe || !checkout.stripeSession) return { state: 'unknown' as const }
  const session = await stripe.checkout.sessions.retrieve(checkout.stripeSession)
  await recordSession(payload, session)
  const after = await payload.findByID({ collection: 'checkouts', id: checkout.id, depth: 0 })
  return after.made ? { order: after.made as number } : { state: session.status ?? 'unknown' }
}

/** The customer went back without paying: lets go of what was held. Gives where to send them. */
export async function cancelCheckout(payload: Payload, token: string): Promise<string> {
  const checkout = await checkoutByToken(payload, token)
  if (!checkout) return '/shop'
  if (checkout.made) return `/shop/thanks/${token}`
  const product = await payload.findByID({
    collection: 'products',
    id: checkout.product as number,
    disableErrors: true,
  })
  const stripe = await stripeFor(payload)
  if (stripe && checkout.stripeSession) {
    try {
      await stripe.checkout.sessions.expire(checkout.stripeSession)
      await drop(payload, checkout)
    } catch {
      // Paid after all, in another tab.
      const { order } = await settle(payload, checkout).catch(() => ({ order: undefined }))
      if (order) return `/shop/thanks/${token}`
    }
  }
  return product ? addressOf(product) : '/shop'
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
  for (const checkout of docs) {
    try {
      if (!checkout.stripeSession) await drop(payload, checkout)
      else if ((await settle(payload, checkout)).state === 'expired') await drop(payload, checkout)
    } catch (error) {
      // From a Stripe account that is no longer connected, for example.
      if (checkout.createdAt < ago(30 * 24 * 60)) await drop(payload, checkout)
      else payload.logger.error({ err: error }, 'A checkout could not be looked up')
    }
  }
  // The order has it all by now.
  await payload.delete({
    collection: 'checkouts',
    where: { made: { exists: true }, createdAt: { less_than: ago(30 * 24 * 60) } },
  })
}
