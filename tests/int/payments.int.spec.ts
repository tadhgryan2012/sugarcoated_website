import { getPayload, type Payload } from 'payload'
import Stripe from 'stripe'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as webhook } from '@/app/api/stripe-webhook/route'
import { checkOpen, orderByToken, paymentsOf, recordSession, startPayment } from '@/lib/payments'
import { connect, stripeFor } from '@/lib/stripe'
import config from '@/payload.config'
import type { Order } from '@/payload-types'

import { fakeStripe } from '../helpers/fakeStripe'

let payload: Payload
let stripe: Awaited<ReturnType<typeof fakeStripe>>
const everything = { id: { exists: true } }
const user = { id: 1, email: 'staff@example.ie', collection: 'users' } as never

const clear = async () => {
  for (const collection of ['payments', 'orders', 'customers'] as const) {
    await payload.delete({ collection, where: everything })
  }
}
const make = (data: Partial<Order> = {}) =>
  payload.create({
    collection: 'orders',
    data: { title: 'Unicorn cake', kind: 'cake', price: 125, ...data },
    depth: 0,
  })
const fresh = (id: number) => payload.findByID({ collection: 'orders', id, depth: 0 })
const amounts = async (id: number) => (await paymentsOf(payload, id)).map((p) => p.amount)
const last = () => [...stripe.sessions.values()].at(-1)!
const as = (session: object) => session as Stripe.Checkout.Session

describe('Taking payments', () => {
  beforeAll(async () => {
    stripe = await fakeStripe()
    vi.stubEnv('STRIPE_API', stripe.address)
    payload = await getPayload({ config: await config })
    await clear()
    expect(await connect(payload, 'sk_test_good1234567890')).toBeNull()
  })
  beforeEach(() => {
    stripe.state.down = false
  })
  afterAll(async () => {
    await clear()
    await payload.updateGlobal({ slug: 'card-payments', data: { key: null, ending: null } })
    stripe.close()
    vi.unstubAllEnvs()
  })

  it('refuses keys that cannot work, and never gives a key back', async () => {
    expect(await connect(payload, 'pk_test_1234567890')).toContain('publishable')
    expect(await connect(payload, 'hello')).toContain('does not look like')
    expect(await connect(payload, 'sk_test_bad1234567890')).toContain('does not accept')

    const kept = await payload.findGlobal({ slug: 'card-payments' })
    expect(kept.key).not.toContain('good')
    const seen = await payload.findGlobal({ slug: 'card-payments', overrideAccess: false, user })
    expect(seen).toMatchObject({ ending: '7890', real: false })
    expect(seen.key).toBeUndefined()
  })

  it('takes the deposit and then the rest', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'deposit')
    expect(last().amount_total).toBe(2500)
    stripe.pay(last().id, 'Aoife@Example.ie', 'Aoife M')
    await checkOpen(payload, await fresh(id))
    expect(await amounts(id)).toEqual([25])
    // Known from now on.
    expect((await payload.findByID({ collection: 'orders', id })).customer).toMatchObject({
      name: 'Aoife M',
      email: 'aoife@example.ie',
    })

    await expect(startPayment(payload, token!, 'deposit')).rejects.toThrow('nothing to pay')
    await startPayment(payload, token!, 'all')
    expect(last().amount_total).toBe(10000)
    stripe.pay(last().id)
    await checkOpen(payload, await fresh(id))
    expect(await amounts(id)).toEqual([25, 100])
    expect((await fresh(id)).openSession).toBeNull()
    await expect(startPayment(payload, token!, 'all')).rejects.toThrow('nothing to pay')
  })

  it('counts one payment once, even when confirmed several times at once', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'all')
    const session = as(stripe.pay(last().id))
    await Promise.all([1, 2, 3, 4].map(() => recordSession(payload, session)))
    await recordSession(payload, session)
    expect(await amounts(id)).toEqual([125])
    expect((await payload.count({ collection: 'customers', where: everything })).totalDocs).toBe(2)
  })

  it('opens one page however often the button is pressed', async () => {
    const { token } = await make()
    const pages = await Promise.all([1, 2].map(() => startPayment(payload, token!, 'all')))
    pages.push(await startPayment(payload, token!, 'all'))
    expect(new Set(pages).size).toBe(1)
  })

  it('keeps a payment that arrives while the order is being changed', async () => {
    const { id, token } = await make()
    const typed = await fresh(id)
    await startPayment(payload, token!, 'deposit')
    await recordSession(payload, as(stripe.pay(last().id)))
    await payload.update({ collection: 'orders', id, data: { ...typed, title: 'Dragon' } as never })
    expect(await amounts(id)).toEqual([25])
  })

  it('closes an open page when the price changes, cash is taken or it is cancelled', async () => {
    const changes: ((id: number) => Promise<unknown>)[] = [
      (id) => payload.update({ collection: 'orders', id, data: { price: 150 } }),
      (id) =>
        payload.update({ collection: 'orders', id, data: { extras: [{ label: 'x', price: 5 }] } }),
      (id) => payload.update({ collection: 'orders', id, data: { progress: 'cancelled' } }),
      (id) =>
        payload.create({
          collection: 'payments',
          data: { order: id, amount: 50, how: 'cash', date: new Date().toISOString() },
        }),
    ]
    for (const change of changes) {
      const { id, token } = await make()
      await startPayment(payload, token!, 'all')
      await payload.update({ collection: 'orders', id, data: { details: 'A note' } })
      expect(last().status).toBe('open')
      await change(id)
      expect(last().status).toBe('expired')
    }
  })

  it('a payment made just before a change is recorded, not lost', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'all')
    stripe.pay(last().id)
    await payload.update({ collection: 'orders', id, data: { price: 150 } })
    expect(await amounts(id)).toEqual([125])
  })

  it('shows money for an order that was deleted meanwhile', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'all')
    const session = as(stripe.pay(last().id))
    await payload.delete({ collection: 'orders', id })
    await recordSession(payload, session)
    const where = { title: { equals: 'Paid for an order that was deleted' } }
    const [order] = (await payload.find({ collection: 'orders', where })).docs
    expect(await amounts(order.id)).toEqual([125])
  })

  it("moves the order to a customer who is known by the payer's email", async () => {
    const add = (name: string, email?: string) =>
      payload.create({ collection: 'customers', data: { name, email, notes: 'mine' } })
    const known = await add('Known', 'known@example.ie')
    const other = await add('From WhatsApp')
    const { id, token } = await make({ customer: other.id })
    await startPayment(payload, token!, 'deposit')
    await recordSession(payload, as(stripe.pay(last().id, 'Known@example.ie', 'Someone Else')))
    expect((await payload.findByID({ collection: 'orders', id })).customer).toMatchObject({
      id: known.id,
      name: 'Known',
      notes: 'mine',
    })
  })

  it('says so when Stripe cannot be reached, and still lets the order be changed', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'all')
    stripe.state.down = true
    await expect(startPayment(payload, token!, 'all')).rejects.toThrow()
    await payload.update({ collection: 'orders', id, data: { price: 150 } })
    expect((await fresh(id)).price).toBe(150)
  })

  it('does not take a payment twice while the bank confirms the first', async () => {
    const { id, token } = await make()
    await startPayment(payload, token!, 'all')
    const session = stripe.pay(last().id)
    session.payment_status = 'unpaid'
    await expect(startPayment(payload, token!, 'all')).rejects.toThrow('still being confirmed')
    session.payment_status = 'paid'
    await expect(startPayment(payload, token!, 'all')).rejects.toThrow('nothing to pay')
    expect(await amounts(id)).toEqual([125])
  })

  it('does not take the example in .env for a key', async () => {
    const { key } = await payload.findGlobal({ slug: 'card-payments' })
    await payload.updateGlobal({ slug: 'card-payments', data: { key: null } })
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_...')
    expect(await stripeFor(payload)).toBeNull()
    await payload.updateGlobal({ slug: 'card-payments', data: { key } })
  })

  it('old, cancelled and made-up links lead nowhere', async () => {
    const { token } = await make({ progress: 'cancelled' })
    for (const link of [token!, 'x'.repeat(32), '', "' or 1=1"]) {
      expect(await orderByToken(payload, link)).toBeUndefined()
    }
  })

  it('nobody signed in can add or remove a payment made on the website', async () => {
    const { id, token } = await make()
    const data = { order: id, amount: 25, how: 'website', date: new Date().toISOString() } as const
    const own = { overrideAccess: false, user }
    await expect(payload.create({ collection: 'payments', data, ...own })).rejects.toThrow(
      'add themselves',
    )
    await startPayment(payload, token!, 'deposit')
    await recordSession(payload, as(stripe.pay(last().id)))
    const [made] = await paymentsOf(payload, id)
    await expect(payload.delete({ collection: 'payments', id: made.id, ...own })).rejects.toThrow(
      'cannot be removed',
    )
  })

  describe("Stripe's own messages", () => {
    const secret = 'whsec_test'
    const message = (session: object, type = 'checkout.session.completed', key = secret) => {
      const body = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: session } })
      const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: key })
      const headers = { 'stripe-signature': signature }
      return webhook(new Request('http://site/api', { method: 'POST', body, headers }))
    }
    const bought = (more: object = {}) => ({
      id: `cs_${Math.random()}`,
      payment_status: 'paid',
      amount_total: 850,
      created: 1_800_000_000,
      customer_details: { email: 'buyer@example.ie', name: 'Buyer' },
      metadata: {},
      ...more,
    })

    beforeAll(() => {
      vi.stubEnv('STRIPE_WEBHOOK_SECRET', secret)
    })

    it('only counts when signed, paid and for this site', async () => {
      const { id } = await make()
      const metadata = { order: String(id) }
      expect((await message(bought({ metadata }), undefined, 'whsec_other')).status).toBe(400)
      expect((await message(bought({ metadata, payment_status: 'unpaid' }))).status).toBe(200)
      const before = await payload.count({ collection: 'orders' })
      // The old website uses the same Stripe account.
      expect((await message(bought({ metadata: { order_id: '55' } }))).status).toBe(200)
      expect(await payload.count({ collection: 'orders' })).toEqual(before)
      expect(await amounts(id)).toEqual([])
      await message(bought({ metadata }), 'checkout.session.async_payment_succeeded')
      expect(await amounts(id)).toEqual([8.5])
    })

    it('something bought in the shop becomes an order, once', async () => {
      const product = await payload.create({
        collection: 'products',
        data: { name: 'Topper', price: 8.5, stock: 3 },
      })
      const session = bought({ metadata: { productId: String(product.id) } })
      await Promise.all([message(session), message(session)])
      const where = { product: { equals: product.id } }
      const { docs } = await payload.find({ collection: 'orders', where })
      expect(docs).toMatchObject([
        { title: 'Topper', kind: 'product', price: 8.5, customer: { email: 'buyer@example.ie' } },
      ])
      expect(await amounts(docs[0].id)).toEqual([8.5])
      const after = await payload.findByID({ collection: 'products', id: product.id })
      expect(after.stock).toBe(2)
      await payload.delete({ collection: 'products', id: product.id })
    })
  })
})
