import type { Payload } from 'payload'
import type Stripe from 'stripe'

import type { Order, Payment } from '@/payload-types'

import type { Gift, OrderToMake } from './basket'
import type { Person } from './checkout'
import { type GiftPart, readCode } from './codes'
import { emailReceipt } from './customerEmails'
import { customerFor } from './customers'
import { notify } from './notifyPayment'
import { sums } from './orders'
import { siteAddress, stripeFor } from './stripe'
import { hold, type Req, together } from './transaction'

/** A reason a customer cannot pay, in words they can be shown. */
export class PayError extends Error {
  constructor(
    message: string,
    public problem: 'card' | 'waiting' | 'gift' | 'choice' = 'card',
  ) {
    super(message)
  }
}

export const paymentsOf = async (payload: Payload, order: number, req?: Req) =>
  (
    await payload.find({
      collection: 'payments',
      where: { order: { equals: order } },
      sort: ['date', 'id'],
      depth: 0,
      pagination: false,
      req,
    })
  ).docs

export async function orderByToken(payload: Payload, token: string) {
  if (!/^[\w-]{32}$/.test(token)) return undefined
  const where = { token: { equals: token } }
  const [order] = (await payload.find({ collection: 'orders', where, limit: 1, depth: 1 })).docs
  return order?.progress === 'cancelled' ? undefined : order
}

const known = async (payload: Payload, session: string, req?: Req) =>
  (
    await payload.count({
      collection: 'payments',
      where: { stripeSession: { equals: session } },
      req,
    })
  ).totalDocs > 0

/** Gives the order the email address used to pay, when its customer had none. */
async function addEmail(
  payload: Payload,
  order: Order,
  session: Stripe.Checkout.Session,
  req: Req,
) {
  const email = session.customer_details?.email?.trim().toLowerCase()
  if (!email) return
  const name = session.customer_details?.name ?? undefined
  const current = order.customer as number | null | undefined
  if (!current) {
    const customer = await customerFor(payload, { name, email }, req)
    await payload.update({ collection: 'orders', id: order.id, data: { customer }, req })
    return
  }
  const customer = await payload.findByID({ collection: 'customers', id: current, depth: 0, req })
  if (customer.email) return
  const where = { email: { equals: email } }
  const [other] = (await payload.find({ collection: 'customers', where, limit: 1, depth: 0, req }))
    .docs
  if (other) {
    await payload.update({ collection: 'orders', id: order.id, data: { customer: other.id }, req })
  } else {
    await payload.update({ collection: 'customers', id: current, data: { email }, req })
  }
}

/** What was bought in the shop: an order for each thing, what was paid for it, and less in stock. */
export async function completeCheckout(
  payload: Payload,
  token: string,
  paid: { session: string; amount: number; date: string; note: string } | null,
  req: Req,
): Promise<Order[]> {
  const { docs: parts } = await payload.find({
    collection: 'checkouts',
    where: { token: { equals: token }, made: { exists: false } },
    sort: 'id',
    depth: 0,
    pagination: false,
    req,
  })
  const orders: Order[] = []
  const pay = async (order: Order, amount: number, more: Pick<Payment, 'how'> & Partial<Payment>) =>
    amount > 0 &&
    (await payload.create({
      collection: 'payments',
      data: { order: order.id, amount: amount / 100, date: new Date().toISOString(), ...more },
      req,
    }))
  let cards = 0
  let left = Math.round((paid?.amount ?? 0) * 100)
  const byCard = async (order: Order, amount: number) => {
    if (!paid || amount <= 0) return
    // Each has its own name, so that none is ever counted twice. The first is looked for.
    const stripeSession = cards++ ? `${paid.session}#${cards}` : paid.session
    await pay(order, amount, { how: 'website', date: paid.date, note: paid.note, stripeSession })
    left -= amount
  }

  for (const part of parts) {
    const where = { id: { equals: (part.product as number) ?? 0 } }
    const [product] = (
      await payload.find({ collection: 'products', where, limit: 1, depth: 0, req })
    ).docs
    if (product?.sells !== 'class' && typeof product?.stock === 'number') {
      const data = { stock: Math.max(0, product.stock - part.quantity) }
      await payload.update({ collection: 'products', id: product.id, data, req })
    }
    const order = await payload.create({
      collection: 'orders',
      data: {
        ...(part.order as OrderToMake),
        customer: await customerFor(payload, part.person as Person, req),
        product: product?.id,
        pictures: part.pictures,
        basket: token,
      },
      depth: 0,
      req,
    })
    orders.push(order)
    await byCard(order, Math.min(left, part.card ?? 0))
    for (const { card, amount } of (part.gifts as GiftPart[] | null) ?? []) {
      await pay(order, amount, { how: 'giftcard', giftCard: card })
    }
    if (part.gift) {
      for (let n = 0; n < part.quantity; n++) {
        const data = { ...(part.gift as Gift), order: order.id }
        await payload.create({ collection: 'gift-cards', data, req })
      }
    }
    await payload.update({ collection: 'checkouts', id: part.id, data: { made: order.id }, req })
    if (part.item) {
      const where = { id: { equals: part.item } }
      await payload.delete({ collection: 'basket-items', where, req })
    }
  }
  // Paid for something that is no longer known: the money still has to show somewhere.
  if (left > 0) {
    const order = await payload.create({
      collection: 'orders',
      data: { title: 'Something from the shop', kind: 'product', price: left / 100 },
      depth: 0,
      req,
    })
    orders.push(order)
    await byCard(order, left)
  }
  return orders
}

/** Tells the admin, and the customer, about one payment for some orders. */
export async function tellAbout(payload: Payload, orders: Order[], amount: number, key: string) {
  if (!orders.length) return
  await notify(
    payload,
    orders.map(({ id }) => id),
    amount,
  )
  await emailReceipt(payload, orders[0].id, key)
}

/**
 * Records a payment that Stripe says was made. Safe to call any number of times for the same one,
 * even at once. Payments that are not for this site are left alone.
 */
export async function recordSession(
  payload: Payload,
  session: Stripe.Checkout.Session,
  outer?: Req,
): Promise<void> {
  const { order: orderId, checkout } = session.metadata ?? {}
  if (session.payment_status !== 'paid' || !(orderId || checkout)) return
  if (await known(payload, session.id, outer)) return

  const amount = (session.amount_total ?? 0) / 100
  const paid = {
    session: session.id,
    amount,
    date: new Date(session.created * 1000).toISOString(),
    note: [session.customer_details?.name, session.customer_details?.email]
      .filter(Boolean)
      .join(', '),
  }
  let paidFor: Order[]
  try {
    paidFor = await together(payload, outer, async (req) => {
      if (checkout) return completeCheckout(payload, checkout, paid, req)
      const where = { id: { equals: Number(orderId) } }
      const found = await payload.find({ collection: 'orders', where, limit: 1, depth: 0, req })
      // Deleted while they were paying: the money still has to show somewhere.
      const order =
        found.docs[0] ??
        (await payload.create({
          collection: 'orders',
          data: { title: 'Paid for an order that was deleted', kind: 'other' },
          depth: 0,
          req,
        }))
      const { date, note } = paid
      await payload.create({
        collection: 'payments',
        data: { order: order.id, amount, how: 'website', date, note, stripeSession: session.id },
        req,
      })
      await addEmail(payload, order, session, req)
      return [order]
    })
  } catch (error) {
    // Recorded by someone else in the meantime.
    if (!outer?.transactionID && (await known(payload, session.id))) return
    throw error
  }
  if (outer?.transactionID) {
    await notify(
      payload,
      paidFor.map(({ id }) => id),
      amount,
      outer,
    )
  } else await tellAbout(payload, paidFor, amount, session.id)
}

const gone = (error: unknown) => (error as Stripe.errors.StripeError)?.code === 'resource_missing'

/**
 * Asks Stripe about the payment page that was last opened for an order, and records the payment
 * if it was made. Gives the page back if it can still be used.
 */
export async function checkOpen(payload: Payload, order: Order, req?: Req) {
  if (!order.openSession) return null
  const stripe = await stripeFor(payload)
  if (!stripe) return null
  const session = await stripe.checkout.sessions.retrieve(order.openSession).catch((error) => {
    if (gone(error)) return null
    throw error
  })
  if (session?.status === 'open') return session
  if (session) await recordSession(payload, session, req)
  // Not yet settled by the customer's bank: ask again later.
  if (session?.status === 'complete' && session.payment_status === 'unpaid') return null
  await payload.update({ collection: 'orders', id: order.id, data: { openSession: null }, req })
  return null
}

/** Stops a payment page that asks for an amount that is no longer right. */
export async function closeOpen(payload: Payload, order: Order, req?: Req) {
  try {
    const session = await checkOpen(payload, order, req)
    if (!session) return
    const stripe = await stripeFor(payload)
    await stripe!.checkout.sessions.expire(session.id)
    await payload.update({ collection: 'orders', id: order.id, data: { openSession: null }, req })
  } catch (error) {
    payload.logger.error({ err: error }, 'An open payment page could not be closed')
  }
}

/** Keeps whether the customer collects it or has it delivered. Gives what is wrong, if anything. */
export async function chooseHandover(
  payload: Payload,
  token: string,
  way: 'collect' | 'deliver',
  address: string,
): Promise<'address' | null> {
  if (way === 'deliver' && (!address || address.length > 500)) return 'address'
  return together(payload, undefined, async (req) => {
    // Pressing the button twice must not add the price of delivery twice.
    await hold(payload, req, `handover-${token}`)
    const found = await orderByToken(payload, token)
    if (!found || found.handover !== 'choose') return null
    const { id, deliveryPrice, extras } = found
    await payload.update({
      collection: 'orders',
      id,
      data: {
        handover: way,
        ...(way === 'deliver' && {
          address,
          extras: [
            ...(extras ?? []),
            ...(deliveryPrice ? [{ label: 'Delivery', price: deliveryPrice }] : []),
          ],
        }),
      },
      req,
    })
    return null
  })
}

/** The address of a Stripe page that takes the deposit, or all that is owed. */
export async function startPayment(payload: Payload, token: string, what: 'deposit' | 'all') {
  const stripe = await stripeFor(payload)
  if (!stripe) throw new PayError('Card payments are not set up yet. Please contact Lisa.')
  let order = await orderByToken(payload, token)
  if (!order) throw new PayError('This link is no longer in use.')

  if (order.handover === 'choose') throw new PayError('Choose how you get it first.', 'choice')

  const open = await checkOpen(payload, order)
  order = (await orderByToken(payload, token))!
  // Paid, but the customer's bank has not confirmed it yet: do not take it twice.
  if (!open && order.openSession) {
    throw new PayError('Your payment is still being confirmed by your bank.', 'waiting')
  }
  const { depositLeft, owed } = sums(order, await paymentsOf(payload, order.id))
  const amount = Math.round((what === 'deposit' ? depositLeft : owed) * 100)
  if (!amount) throw new PayError('There is nothing to pay at the moment.')
  // Stripe takes no less than this.
  if (amount < 50) throw new PayError('That is too little to pay by card. Please contact Lisa.')
  if (open?.url && open.amount_total === amount) return open.url
  if (open) await stripe.checkout.sessions.expire(open.id)

  const page = `${siteAddress()}/pay/${token}`
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: amount,
            product_data: {
              name: `${what === 'deposit' ? 'Deposit: ' : ''}${order.title ?? 'Your order'}`,
            },
          },
        },
      ],
      metadata: { order: String(order.id) },
      success_url: `${page}?back=1`,
      cancel_url: page,
    },
    // Pressing the button twice opens one page.
    { idempotencyKey: `order-${order.id}-${amount}-${order.openSession ?? 'first'}-${token}` },
  )
  const data = { openSession: session.id }
  await payload.update({ collection: 'orders', id: order.id, data })
  return session.url!
}

/** Pays what it can of an order with a gift card, at once. */
export async function payByGift(payload: Payload, token: string, code: string) {
  const order = await orderByToken(payload, token)
  if (!order) throw new PayError('This link is no longer in use.')
  if (order.handover === 'choose') throw new PayError('Choose how you get it first.', 'choice')
  const open = await checkOpen(payload, order)
  if (!open && (await orderByToken(payload, token))?.openSession) {
    throw new PayError('Your payment is still being confirmed by your bank.', 'waiting')
  }
  // Closed first, so that the same money cannot also be paid by card.
  if (open) await closeOpen(payload, order)
  const payment = await together(payload, undefined, async (req) => {
    await hold(payload, req, 'gift-cards')
    const found = await readCode(payload, code, undefined, req)
    if (typeof found === 'string' || found.kind !== 'gift') throw new PayError('', 'gift')
    const { owed } = sums(order, await paymentsOf(payload, order.id, req))
    const amount = Math.min(found.left, Math.round(owed * 100)) / 100
    if (!amount) throw new PayError('There is nothing to pay at the moment.')
    const date = new Date().toISOString()
    const data = {
      order: order.id,
      amount,
      how: 'giftcard',
      giftCard: found.card.id,
      date,
    } as const
    return payload.create({ collection: 'payments', data, req })
  })
  await tellAbout(payload, [order], payment.amount, `gift-${payment.id}`)
}
