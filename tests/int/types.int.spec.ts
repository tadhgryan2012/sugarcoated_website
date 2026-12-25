// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { addToBasket, newBasket, showBasket } from '@/lib/basket'
import { emailFor, emailReceipt } from '@/lib/customerEmails'
import { addDays, balanceDay, sums, todayInIreland } from '@/lib/orders'
import { chooseHandover, payByGift, startPayment } from '@/lib/payments'
import { orderStart, seedTypes, typeByKey } from '@/lib/productTypes'
import { missing, waysOf } from '@/lib/shop'
import config from '@/payload.config'
import type { Order, Product, ProductType } from '@/payload-types'
import { completeTypes } from '@/upgrade/types'

let payload: Payload
const all = { id: { exists: true } }
const user = { id: 1, email: 'staff@example.ie', collection: 'users' } as never

const clear = async () => {
  for (const collection of [
    ...(['basket-items', 'checkouts', 'sent-emails', 'payments', 'orders'] as const),
    ...(['customers', 'products', 'tags'] as const),
  ]) {
    await payload.delete({ collection, where: all })
  }
  await payload.delete({ collection: 'product-types', where: { seedKey: { exists: false } } })
}
const type = (data: Partial<ProductType> = {}) =>
  payload.create({
    collection: 'product-types',
    data: { name: 'Cookie boxes', gets: 'item', ordering: 'website', ...data } as ProductType,
    depth: 0,
  })
const product = (data: Partial<Product>) =>
  payload.create({
    collection: 'products',
    data: { name: 'Box', price: 20, when: 'none', ...data } as Product,
    depth: 0,
  })
const order = (data: Partial<Order> = {}) =>
  payload.create({ collection: 'orders', data: { title: 'Box', price: 100, ...data }, depth: 0 })
const fresh = (id: number) => payload.findByID({ collection: 'orders', id, depth: 0 })

describe('Types of product', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await clear()
    await seedTypes(payload)
  })
  afterAll(clear)

  it('start once, and are not put back when there are any', async () => {
    expect(await seedTypes(payload)).toBe(0)
    expect((await typeByKey(payload, 'wedding'))!).toMatchObject({
      deposit: 100,
      balanceBefore: 14,
    })
  })

  it('decide how a product is sold, unless the product says otherwise', async () => {
    const boxes = await type({ uses: ['stock'] })
    const box = await product({ type: boxes.id })
    expect(box).toMatchObject({
      ...{ sells: 'item', ordering: 'website', ways: ['collect'] },
      rules: { gets: 'item', uses: ['stock'] },
    })
    const asked = await payload.update({
      collection: 'products',
      id: box.id,
      data: { ordering: 'ask' },
      depth: 0,
    })
    expect(asked).toMatchObject({ sells: 'ask', type: boxes.id })
    // From before there were types.
    const old = await product({ sells: 'item', delivery: 4 })
    expect(old).toMatchObject({
      type: (await typeByKey(payload, 'shop'))!.id,
      ways: ['collect', 'deliver'],
    })
    await expect(
      payload.create({
        collection: 'products',
        data: { name: 'None' } as Product,
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow('Type')
  })

  it('tell their products when what they have changes, and nothing else about them', async () => {
    const boxes = await type({ uses: ['stock'] })
    const { id } = await product({
      ...{ type: boxes.id, stock: 4 },
      choices: [{ label: 'Ribbon', type: 'tick', price: 2 }],
    })
    await payload.update({
      collection: 'product-types',
      id: boxes.id,
      data: { uses: ['stock', 'choices'] },
    })
    const after = await payload.findByID({ collection: 'products', id, depth: 0 })
    expect(after).toMatchObject({ rules: { uses: ['stock', 'choices'] }, stock: 4, price: 20 })
    expect(after.choices).toMatchObject([{ label: 'Ribbon', price: 2 }])
  })

  it('cannot be deleted, or be got another way, while something is of that type', async () => {
    const boxes = await type()
    const box = await product({ type: boxes.id })
    const remove = () => payload.delete({ collection: 'product-types', id: boxes.id })
    await expect(remove()).rejects.toThrow('products of this type')
    await expect(
      payload.update({ collection: 'product-types', id: boxes.id, data: { gets: 'class' } }),
    ).rejects.toThrow('How do people get it')
    await payload.delete({ collection: 'products', id: box.id })
    const made = await order({ type: boxes.id })
    await expect(remove()).rejects.toThrow('orders of this type')
    await payload.delete({ collection: 'orders', id: made.id })
    await remove()
  })

  it('give an order its deposit and day to pay, which then stay', async () => {
    const boxes = await type({ deposit: 30, balanceBefore: 10 })
    const dueDate = `${addDays(todayInIreland(), 40)}T12:00:00.000Z`
    const { id } = await order({ type: boxes.id, dueDate })
    await payload.update({
      collection: 'product-types',
      id: boxes.id,
      data: { deposit: 60, balanceBefore: 2 },
    })
    await payload.update({ collection: 'orders', id, data: { details: 'Blue' } })
    const after = await fresh(id)
    expect(sums(after, []).deposit).toBe(30)
    expect(balanceDay(after)).toBe(addDays(todayInIreland(), 30))
    // Nothing is asked first for something else.
    expect(sums(await order({ type: null }), []).deposit).toBe(0)
  })

  it('have emails of their own, or the general ones', async () => {
    const general = {
      balance: { on: false, days: 7, subject: 'General' },
      receipt: { on: true },
    } as never
    const own = { emails: { balance: { send: 'yes', days: 21, message: 'Ours' } } } as never
    expect(emailFor('balance', general)).toMatchObject({ on: false, days: 7 })
    expect(emailFor('balance', general, own)).toMatchObject({
      ...{ on: true, days: 21, subject: 'General', message: 'Ours' },
    })
    const none = { emails: { receipt: { send: 'no' } } } as never
    expect([emailFor('receipt', general, none).on, emailFor('receipt', general).on]).toEqual([
      false,
      true,
    ])

    const customer = await payload.create({
      collection: 'customers',
      data: { name: 'Ann', email: 'types@example.ie' },
    })
    const quiet = await type({ emails: { receipt: { send: 'no' } } })
    const sent = async (type: number) => {
      const { id } = await order({ type, customer: customer.id })
      const paid = { order: id, amount: 5, how: 'cash', date: new Date().toISOString() } as const
      const payment = await payload.create({ collection: 'payments', data: paid })
      await emailReceipt(payload, id, `test-${payment.id}`)
      const where = { order: { equals: id } }
      return (await payload.count({ collection: 'sent-emails', where })).totalDocs
    }
    expect(await sent(quiet.id)).toBe(0)
    expect(await sent((await type()).id)).toBe(1)
  })
})

describe('Collection or delivery', () => {
  const both: Product['ways'] = ['collect', 'deliver']

  it('is for the customer to choose, or is as the product says', async () => {
    const boxes = await type()
    const get = async (data: Partial<Product>, handover: string) => {
      const { id } = await product({ type: boxes.id, ...data })
      const basket = newBasket()
      const form = new FormData()
      form.set('product', String(id))
      form.set('handover', handover)
      await addToBasket(payload, basket, form)
      const [line] = (await showBasket(payload, basket)).lines
      return line.handover
    }
    expect(await get({ ways: both, delivery: 5 }, 'deliver')).toBe('deliver')
    expect(await get({ ways: both, delivery: 5 }, 'collect')).toBe('collect')
    // Nobody can choose what is not offered.
    expect(await get({ ways: ['collect'], delivery: 5 }, 'deliver')).toBe('collect')
    expect(await get({ ways: ['deliver'], delivery: 5 }, 'collect')).toBe('deliver')
    expect(waysOf({})).toEqual(['collect'])
    expect(missing({ sells: 'item', price: 5, ways: ['deliver'] })).toContain('delivery costs')
  })

  it('starts an order as its type says', async () => {
    const cakes = { gets: 'item', ways: both, delivery: 15 } as ProductType
    expect(orderStart(cakes)).toEqual({ handover: 'choose', deliveryPrice: 15 })
    expect(orderStart({ ...cakes, ways: ['deliver'] }).handover).toBe('deliver')
    expect(orderStart({ gets: 'class' } as ProductType).handover).toBe('attend')
    expect(orderStart(null).handover).toBe('collect')
  })

  it('is chosen once by who pays, before they can pay', async () => {
    const { id, token } = await order({
      ...{ handover: 'choose', deliveryPrice: 15, deposit: 0 },
      extras: [{ label: 'Candles', price: 3 }],
    })
    await expect(startPayment(payload, token!, 'all')).rejects.toThrow()
    await expect(payByGift(payload, token!, 'X')).rejects.toMatchObject({ problem: 'choice' })
    expect(await chooseHandover(payload, token!, 'deliver', '')).toBe('address')
    expect((await fresh(id)).handover).toBe('choose')
    // Pressed twice at once.
    await Promise.all([1, 2].map(() => chooseHandover(payload, token!, 'deliver', '1 Main St')))
    const after = await fresh(id)
    expect(after).toMatchObject({ handover: 'deliver', address: '1 Main St' })
    expect(after.extras).toMatchObject([{ label: 'Candles' }, { label: 'Delivery', price: 15 }])
    expect(sums(after, []).total).toBe(118)
    await chooseHandover(payload, token!, 'collect', '')
    expect((await fresh(id)).handover).toBe('deliver')

    const free = await order({ handover: 'choose', deliveryPrice: 15 })
    await chooseHandover(payload, free.token!, 'collect', '')
    expect(await fresh(free.id)).toMatchObject({ handover: 'collect', extras: [] })
  })
})

describe('What was there before types', () => {
  it('gets one, and an order asks what it asked before', async () => {
    await clear()
    const query = (text: string, values: unknown[] = []) => payload.db.pool.query(text, values)
    const customer = await payload.create({ collection: 'customers', data: { name: 'Untagged' } })
    const orders: Record<string, number> = {}
    for (const kind of ['cake', 'wedding', 'party', 'class', 'other']) {
      const { id } = await order({ customer: customer.id })
      orders[kind] = id
      await query(
        `update orders set kind = $1, type_id = null, usual_deposit = null,
           balance_before = null where id = $2`,
        [kind, id],
      )
    }
    const { id: booked } = await order({ session: 'abc', deposit: 0 })
    await query(`update orders set kind = 'class', type_id = null where id = $1`, [booked])
    const tag = await payload.create({ collection: 'tags', data: { name: 'Classes' } })
    await query(`update tags set adds = 'class' where id = $1`, [tag.id])
    const cake = await product({ sells: 'ask', seedKey: 'wedding-cakes-made-for-you' })
    await query('update products set type_id = null, ordering = null, rules = null')

    await completeTypes(payload)
    const seen = async (id: number) => {
      const made = await payload.findByID({ collection: 'orders', id, depth: 1 })
      return [(made.type as ProductType | null)?.seedKey ?? null, sums(made, []).deposit]
    }
    expect(await seen(orders.cake)).toEqual(['cake', 25])
    expect(await seen(orders.wedding)).toEqual(['wedding', 100])
    expect(await seen(orders.party)).toEqual(['party', 50])
    expect(await seen(orders.class)).toEqual(['private', 100])
    expect(await seen(orders.other)).toEqual([null, 0])
    expect(await seen(booked)).toEqual(['class', 0])
    const after = await payload.findByID({ collection: 'products', id: cake.id, depth: 1 })
    expect((after.type as ProductType).seedKey).toBe('wedding')
    expect(after).toMatchObject({ ordering: 'ask', sells: 'ask' })
    const { types, adds } = await payload.findByID({ collection: 'tags', id: tag.id, depth: 1 })
    expect(types!.map((type) => (type as ProductType).seedKey)).toEqual(['class', 'private'])
    expect(adds).toBeNull()
    // Someone without the tag is not given it by this.
    const { tags } = await payload.findByID({ collection: 'customers', id: customer.id, depth: 0 })
    expect(tags ?? []).toEqual([])
  })
})
