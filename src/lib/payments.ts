import type { Payload, PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import type { Order } from '@/payload-types'

import { customerFor } from './customers'
import { notify } from './notifyPayment'
import { sums } from './orders'
import { siteAddress, stripeFor } from './stripe'

type Req = Partial<PayloadRequest>

/** A reason a customer cannot pay, in words they can be shown. */
export class PayError extends Error {
  constructor(
    message: string,
    public problem: 'card' | 'waiting' = 'card',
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

/** All of it is kept, or none of it. */
async function together<T>(payload: Payload, req: Req | undefined, work: (req: Req) => Promise<T>) {
  if (req?.transactionID) return work(req)
  const transactionID = (await payload.db.beginTransaction()) ?? undefined
  try {
    const result = await work({ transactionID })
    if (transactionID) await payload.db.commitTransaction(transactionID)
    return result
  } catch (error) {
    if (transactionID) await payload.db.rollbackTransaction(transactionID)
    throw error
  }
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

/** Something bought in the shop: an order for it, and one less in stock. */
async function shopOrder(payload: Payload, session: Stripe.Checkout.Session, req: Req) {
  const id = Number(session.metadata!.productId)
  const product = await payload
    .findByID({ collection: 'products', id, depth: 0, req })
    .catch(() => null)
  if (product && typeof product.stock === 'number') {
    const data = { stock: Math.max(0, product.stock - 1) }
    await payload.update({ collection: 'products', id, data, req })
  }
  return payload.create({
    collection: 'orders',
    data: {
      title: product?.name ?? 'Something from the shop',
      kind: 'product',
      product: product?.id,
      price: (session.amount_total ?? 0) / 100,
    },
    depth: 0,
    req,
  })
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
  const { order: orderId, productId } = session.metadata ?? {}
  if (session.payment_status !== 'paid' || !(orderId || productId)) return
  if (await known(payload, session.id, outer)) return

  let paidFor: Order
  try {
    paidFor = await together(payload, outer, async (req) => {
      let order: Order | null = null
      if (orderId) {
        const where = { id: { equals: Number(orderId) } }
        const found = await payload.find({ collection: 'orders', where, limit: 1, depth: 0, req })
        order = found.docs[0] ?? null
        // Deleted while they were paying: the money still has to show somewhere.
        order ??= await payload.create({
          collection: 'orders',
          data: { title: 'Paid for an order that was deleted', kind: 'other' },
          depth: 0,
          req,
        })
      } else order = await shopOrder(payload, session, req)

      await payload.create({
        collection: 'payments',
        data: {
          order: order.id,
          amount: (session.amount_total ?? 0) / 100,
          how: 'website',
          date: new Date(session.created * 1000).toISOString(),
          stripeSession: session.id,
          note: [session.customer_details?.name, session.customer_details?.email]
            .filter(Boolean)
            .join(', '),
        },
        req,
      })
      await addEmail(payload, order, session, req)
      return order
    })
  } catch (error) {
    // Recorded by someone else in the meantime.
    if (!outer?.transactionID && (await known(payload, session.id))) return
    throw error
  }
  await notify(payload, paidFor.id, (session.amount_total ?? 0) / 100, outer)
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

/** The address of a Stripe page that takes the deposit, or all that is owed. */
export async function startPayment(payload: Payload, token: string, what: 'deposit' | 'all') {
  const stripe = await stripeFor(payload)
  if (!stripe) throw new PayError('Card payments are not set up yet. Please contact Lisa.')
  let order = await orderByToken(payload, token)
  if (!order) throw new PayError('This link is no longer in use.')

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
