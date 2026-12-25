// @vitest-environment node
import fs from 'fs'
import path from 'path'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as download } from '@/app/api/download/[token]/[file]/route'
import {
  checkoutByToken,
  cancelCheckout,
  settle,
  startCheckout,
  sweepCheckouts,
} from '@/lib/checkout'
import { addToBasket, newBasket, quote, removeItem, showBasket, sweepBaskets } from '@/lib/basket'
import { emailCustomer, remindersFor, sendReminders } from '@/lib/customerEmails'
import { addDays, sums, todayInIreland } from '@/lib/orders'
import { payByGift, paymentsOf } from '@/lib/payments'
import { classDays } from '@/lib/places'
import { basket, inShop, missing, openDays } from '@/lib/shop'
import { shopSections } from '@/lib/shopSections'
import { mostFor, type Plan, weekOf } from '@/lib/weeks'
import { workFor } from '@/lib/work'
import { moveToHours } from '@/upgrade/hours'
import { folders } from '@/lib/storage'
import { comingEvents } from '@/lib/events'
import { seedTypes, typeByKey } from '@/lib/productTypes'
import { connect } from '@/lib/stripe'
import config from '@/payload.config'
import type { Order, Product } from '@/payload-types'

import { fakeStripe } from '../helpers/fakeStripe'

let payload: Payload
let stripe: Awaited<ReturnType<typeof fakeStripe>>
const today = todayInIreland()
const noon = (day: string) => `${day}T12:00:00.000Z`
const everything = { id: { exists: true } }

const clear = async () => {
  for (const collection of [
    ...([
      'basket-items',
      'discounts',
      'sent-emails',
      'checkouts',
      'payments',
      'gift-cards',
      'orders',
      'customers',
    ] as const),
    ...(['products', 'shop-sections', 'private-files'] as const),
  ]) {
    await payload.delete({ collection, where: everything })
  }
}
const product = (data: Partial<Product>) =>
  payload.create({
    collection: 'products',
    data: { name: 'Topper', sells: 'item', when: 'none', price: 8.5, ...data } as Product,
    depth: 0,
  })
/** A day next month that only so many can still be made for, at an hour each. */
const later = addDays(today, 30)
const scarce = async (hours: number, data: Partial<Product> = {}) => {
  await payload.updateGlobal({ slug: 'working-hours', data: { hours, plan: {} } })
  return product({ when: 'days', days: [{ date: noon(later) }], hours: 1, ...data })
}
const normal = () => payload.updateGlobal({ slug: 'working-hours', data: { hours: 48, plan: {} } })
const person = {
  name: 'Aoife Murphy',
  email: 'Aoife@example.ie',
  phone: '087 1',
  terms: 'on',
  date: later,
}
const form = (values: Record<string, string | Blob>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries({ ...person, ...values })) data.set(name, value)
  return data
}
type Values = Record<string, string | Blob>
const add = (basket: string, { id }: { id: number }, more: Values = {}) =>
  addToBasket(payload, basket, form({ product: String(id), ...more }))
const pay = (basket: string, more: Values = {}, codes: string[] = []) => {
  const data = form(more)
  for (const code of codes) data.append('code', code)
  return startCheckout(payload, basket, data)
}
/** Someone who buys one thing. */
const start = async (thing: { id: number }, more: Values = {}) => {
  const basket = newBasket()
  await add(basket, thing, more)
  return pay(basket, more)
}
const last = () => [...stripe.sessions.values()].at(-1)!
const tokenOf = (session = last()) => session.success_url.split('/').at(-1)!
const finish = async () => {
  const token = tokenOf()
  stripe.pay(last().id, 'aoife@example.ie')
  const { order } = await settle(payload, (await checkoutByToken(payload, token))!)
  return payload.findByID({ collection: 'orders', id: order!, depth: 0 })
}
const waiting = async () => (await payload.count({ collection: 'checkouts' })).totalDocs
const age = async (minutes: number) => {
  const before = new Date(Date.now() - minutes * 60_000).toISOString()
  await payload.db.pool.query('update checkouts set created_at = $1', [before])
}

beforeAll(async () => {
  stripe = await fakeStripe()
  vi.stubEnv('STRIPE_API', stripe.address)
  payload = await getPayload({ config: await config })
  await seedTypes(payload)
  await clear()
  expect(await connect(payload, 'sk_test_good1234567890')).toBeNull()
})
beforeEach(async () => {
  await clear()
  await normal()
})
afterAll(async () => {
  await clear()
  await payload.updateGlobal({ slug: 'card-payments', data: { key: null, ending: null } })
  await normal()
  stripe.close()
  vi.unstubAllEnvs()
})

describe('A basket', () => {
  const orders = async () =>
    (await payload.find({ collection: 'orders', sort: 'id', depth: 0, pagination: false })).docs
  const card = (value: number, more: object = {}) =>
    payload.create({ collection: 'gift-cards', data: { value, ...more } as never, depth: 0 })
  const left = async (id: number) => (await payload.findByID({ collection: 'gift-cards', id })).left

  it('makes an order of each thing, each with its part of the payment', async () => {
    const basket = newBasket()
    const topper = await product({})
    const cake = await product({ name: 'Cake', price: 100, deposit: 25 })
    await add(basket, topper, { quantity: '2' })
    await add(basket, cake)
    await pay(basket)
    expect(last().amount_total).toBe(17_00 + 25_00)
    const first = await finish()
    const [a, b] = await orders()
    expect([a.title, b.title, first.id]).toEqual(['2 × Topper', 'Cake', a.id])
    expect(a.basket).toBe(b.basket)
    const paid = async (id: number) => (await paymentsOf(payload, id)).map((p) => p.amount)
    expect([await paid(a.id), await paid(b.id)]).toEqual([[17], [25]])
    expect((await showBasket(payload, basket)).lines).toEqual([])
    // Being told again changes nothing.
    await settle(payload, (await checkoutByToken(payload, tokenOf()))!)
    expect(await orders()).toHaveLength(2)
    const { docs } = await payload.find({ collection: 'sent-emails' })
    expect(docs).toHaveLength(1)
    expect(JSON.stringify(docs[0])).toContain('2 × Topper, Cake')
  })

  it('delivers what goes out on one day once', async () => {
    const basket = newBasket()
    const to = { handover: 'deliver', address: '1 Main St' }
    await add(basket, await product({ delivery: 10 }), to)
    await add(basket, await product({ delivery: 15 }), to)
    await add(basket, await product({ delivery: 12 }))
    const found = await quote(payload, basket)
    expect([found.delivery, found.total]).toEqual([15_00, 3 * 8_50 + 15_00])
    await expect(pay(basket)).rejects.toThrow('address')
  })

  it('is only opened by its own visitor, and says what can no longer be had', async () => {
    const [mine, other] = [newBasket(), newBasket()]
    const thing = await scarce(1)
    await add(mine, thing)
    const [{ item }] = (await showBasket(payload, mine)).lines
    await removeItem(payload, other, item)
    expect((await showBasket(payload, mine)).lines).toHaveLength(1)
    expect((await showBasket(payload, '')).lines).toEqual([])
    await scarce(0)
    const after = await showBasket(payload, mine)
    expect([after.lines.length, after.problems[0].words]).toEqual([
      0,
      expect.stringContaining('fully booked'),
    ])
    await expect(pay(mine)).rejects.toThrow('fully booked')
  })

  it('starting again lets go of the first try', async () => {
    const basket = newBasket()
    await add(basket, await scarce(1))
    await pay(basket)
    const before = last()
    await pay(basket)
    expect(before.status).toBe('expired')
    expect(await waiting()).toBe(1)
  })

  it('paid twice at once is one order', async () => {
    const basket = newBasket()
    await add(basket, await product({ price: 10 }))
    const { code } = await card(100)
    const all = await Promise.allSettled([pay(basket, {}, [code!]), pay(basket, {}, [code!])])
    expect(all.filter(({ status }) => status === 'fulfilled').length).toBeGreaterThan(0)
    expect(await orders()).toHaveLength(1)
  })

  it('sells gift cards, which then pay for things', async () => {
    const gift = await product({ name: 'Gift card', sells: 'gift', price: null, amounts: [20, 50] })
    await expect(start(gift, { amount: '1' })).rejects.toThrow('amount')
    await start(gift, { amount: '50', quantity: '2', to: 'Mam' })
    expect(last().amount_total).toBe(100_00)
    await finish()
    const { docs } = await payload.find({ collection: 'gift-cards', sort: 'id', depth: 0 })
    expect(docs.map(({ value, to, left }) => [value, to, left])).toEqual([
      [50, 'Mam', 50],
      [50, 'Mam', 50],
    ])
    expect(docs[0].expires! > addDays(today, 5 * 365)).toBe(true)

    // It covers all of one thing: no card payment, and the order is made at once.
    const basket = newBasket()
    await add(basket, await product({ price: 30 }))
    const address = await pay(basket, {}, [docs[0].code!.toLowerCase().replaceAll('-', ' ')])
    expect(address).toMatch(/^\/shop\/thanks\//)
    expect(await left(docs[0].id)).toBe(20)
    const made = (await orders()).at(-1)!
    expect(sums(made, await paymentsOf(payload, made.id)).owed).toBe(0)

    // Nearly all of another: enough is left over for Stripe to take.
    await add(basket, await product({ price: 70.2 }))
    await pay(basket, {}, [docs[0].code!, docs[1].code!])
    expect(last().amount_total).toBe(50)
  })

  it('holds what is on a card while someone pays, and gives it back', async () => {
    const { id, code } = await card(20)
    const [one, two] = [newBasket(), newBasket()]
    const cake = await product({ price: 60 })
    await add(one, cake)
    await add(two, cake)
    await pay(one, {}, [code!])
    expect(last().amount_total).toBe(40_00)
    await expect(pay(two, {}, [code!])).rejects.toThrow('nothing left')
    await cancelCheckout(payload, tokenOf())
    expect(await left(id)).toBe(20)
    await pay(two, {}, [code!])
    const order = await finish()
    expect((await paymentsOf(payload, order.id)).map((p) => p.how).sort()).toEqual([
      'giftcard',
      'website',
    ])
    expect(await left(id)).toBe(0)
  })

  it('refuses cards that are stopped, out of date or made up, and never buys a gift card', async () => {
    const basket = newBasket()
    await add(basket, await product({ name: 'G', sells: 'gift', price: null, amounts: [20] }), {
      amount: '20',
    })
    const bad = [
      (await card(10, { stopped: true })).code!,
      (await card(10, { expires: noon('2020-01-01') })).code!,
      'NOPE-NOPE',
    ]
    expect((await quote(payload, basket, bad)).codeProblems).toHaveLength(3)
    const good = await quote(payload, basket, [(await card(50)).code!])
    expect([good.gifts, good.card]).toEqual([[], 20_00])
  })

  it('takes a discount off, but not off delivery or gift cards', async () => {
    const discount = (data: object) =>
      payload.create({ collection: 'discounts', data: data as never })
    await discount({ code: 'Easter 10', kind: 'percent', off: 10 })
    await discount({ code: 'FIVE', kind: 'euro', off: 5 })
    await discount({ code: 'LATE', kind: 'euro', off: 5, from: noon(addDays(today, 3)) })
    const basket = newBasket()
    await add(basket, await product({ price: 20, delivery: 10 }), { handover: 'deliver' })
    await add(basket, await product({ name: 'G', sells: 'gift', price: null, amounts: [20] }), {
      amount: '20',
    })
    expect((await quote(payload, basket, ['easter10'])).total).toBe(18_00 + 10_00 + 20_00)
    expect((await quote(payload, basket, ['five'])).total).toBe(15_00 + 10_00 + 20_00)
    expect((await quote(payload, basket, ['five', 'easter10', 'late'])).codeProblems).toHaveLength(
      2,
    )
    await pay(basket, { address: '1 Main St' }, ['easter10'])
    const order = await finish()
    expect(sums(order, []).total).toBe(28)
  })

  it('a gift card pays for a cake from its own link', async () => {
    const order = await payload.create({
      collection: 'orders',
      data: { title: 'Custom cake', price: 100, deposit: 25 } as never,
      depth: 0,
    })
    const { id, code } = await card(60)
    await expect(payByGift(payload, order.token!, 'WRONG-CODE')).rejects.toThrow()
    await Promise.allSettled([1, 2].map(() => payByGift(payload, order.token!, code!)))
    expect(await left(id)).toBe(0)
    expect(sums(order, await paymentsOf(payload, order.id)).owed).toBe(40)
    await expect(payload.delete({ collection: 'gift-cards', id })).rejects.toThrow('has been used')
    // Taking the payment away gives it back to the card.
    const [paid] = await paymentsOf(payload, order.id)
    await payload.delete({ collection: 'payments', id: paid.id })
    expect(await left(id)).toBe(60)
  })

  it('is thrown away after two weeks, with its pictures', async () => {
    const image = await sharp({ create: { width: 9, height: 9, channels: 3, background: 'red' } })
      .png()
      .toBuffer()
    const cake = await product({ choices: [{ label: 'Photo', type: 'picture' }] as never })
    const basket = newBasket()
    const file = new File([new Uint8Array(image)], 'a.png', { type: 'image/png' })
    await add(basket, cake, { [`choice-${cake.choices![0].id}`]: file })
    const kept = async () => (await payload.count({ collection: 'private-files' })).totalDocs
    await sweepBaskets(payload)
    expect(await kept()).toBe(1)
    await payload.db.pool.query("update basket_items set created_at = now() - interval '15 days'")
    await sweepBaskets(payload)
    expect([await kept(), (await showBasket(payload, basket)).lines.length]).toEqual([0, 0])
  })
})

describe('Events', () => {
  const soon = noon(addDays(today, 5))
  const event = (data: Partial<Product>) =>
    product({ name: 'Evening', sells: 'class', sessions: [{ date: soon, places: 3 }], ...data })
  const book = (thing: Product, more: Values = {}) =>
    start(thing, { session: thing.sessions![0].id!, ...more })
  const orders = async () =>
    (await payload.find({ collection: 'orders', sort: 'id', depth: 0, pagination: false })).docs

  it('a free one is booked without paying, until it is full', async () => {
    const free = await event({ price: 0 })
    const before = stripe.sessions.size
    expect(await book(free, { quantity: '2' })).toMatch(/^\/shop\/thanks\//)
    expect(stripe.sessions.size).toBe(before)
    const [order] = await orders()
    expect(sums(order, [])).toMatchObject({ total: 0, owed: 0, state: 'paid' })
    await expect(book(free, { quantity: '2' })).rejects.toThrow('Only 1 place')
    await expect(book(free, { quantity: '11' })).rejects.toThrow('how many')

    // Not even by asking twice in one basket, or two people at once.
    const basket = newBasket()
    const session = free.sessions![0].id!
    await add(basket, free, { session })
    await add(basket, free, { session })
    await expect(pay(basket)).rejects.toThrow('Only 1 place')
    const both = await Promise.allSettled([book(free), book(free)])
    expect(both.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
  })

  it('one paid on the day is booked now, and owed then', async () => {
    const hall = await event({
      price: 12,
      booking: 'place',
      deposit: 5,
      sessions: [{ date: soon }],
    })
    // No limit to who can come.
    await book(hall, { quantity: '9' })
    await book(hall, { quantity: '9' })
    const [order] = await orders()
    expect(sums(order, [])).toMatchObject({ total: 108, owed: 108, depositLeft: 0 })
    const { docs } = await payload.find({ collection: 'sent-emails' })
    expect(docs).toHaveLength(2)
  })

  it('one that nobody books is listed, but cannot be ordered', async () => {
    const market = await event({
      name: 'Market',
      price: null,
      booking: 'none',
      place: 'Cahir',
      sessions: [{ date: soon, time: '9am' }, { date: noon(addDays(today, -1)) }],
    })
    await expect(book(market)).rejects.toThrow('do not need to book')
    await event({ name: 'Hidden', price: 5, hidden: true })
    await event({
      name: 'Class',
      price: 45,
      sessions: [{ date: noon(addDays(today, 2)), places: 1 }],
    })
    const found = await comingEvents(payload)
    expect(found.map((e) => [e.name, e.price, e.room, e.button, e.place])).toEqual([
      ['Class', '€45 each', '1 place left', 'Book', null],
      ['Market', undefined, undefined, 'Details', 'Cahir'],
    ])
    expect((await shopSections(payload)).flatMap((s) => s.products.map((p) => p.name))).toEqual([
      'Class',
    ])
  })

  it('can be free, which nothing else can', async () => {
    await expect(product({ price: 0 })).rejects.toThrow()
    expect(missing({ sells: 'class', sessions: [{ date: soon }] })).toContain('0 if it is free')
  })
})

describe('What is in the shop', () => {
  it('shows a product only in its season, unless hidden', () => {
    expect(inShop({}, '2027-01-10')).toBe(true)
    expect(inShop({ hidden: true }, '2027-01-10')).toBe(false)
    const season = { showFrom: noon('2027-01-05'), showUntil: noon('2027-01-10') }
    expect(inShop(season, '2027-01-04')).toBe(false)
    expect(inShop(season, '2027-01-05')).toBe(true)
    expect(inShop(season, '2027-01-10')).toBe(true)
    expect(inShop(season, '2027-01-11')).toBe(false)
  })

  it('leaves out sections with nothing to show, and keeps what is in no section', async () => {
    const section = (title: string, position: number) =>
      payload.create({ collection: 'shop-sections', data: { title, position } as never })
    const [christmas, cakes] = [await section('Christmas', 1), await section('Cakes & Más', 2)]
    expect(cakes.slug).toBe('cakes-mas')
    await product({ name: 'Log', sections: [christmas.id], showUntil: noon('2020-12-24') })
    await product({ name: 'Cake', sections: [cakes.id] })
    await product({ name: 'Loose' })
    const found = await shopSections(payload)
    expect(found.map((s) => [s.title, s.products.map((p) => p.name)])).toEqual([
      ['Cakes & Más', ['Cake']],
      ['More', ['Loose']],
    ])
  })

  it('says what a product still needs', () => {
    expect(missing({ sells: 'item' })).toContain('price')
    expect(missing({ sells: 'download', price: 5 })).toContain('files')
    const past = [{ date: noon('2020-01-01'), places: 5 }]
    expect(missing({ sells: 'class', price: 5, sessions: past })).toContain('date')
    expect(missing({ sells: 'ask' })).toContain('page')
    expect(missing({ price: 5 })).toBeNull()
  })

  it('offers only days that are free, after enough notice', () => {
    // 1 January 2027 is a Friday.
    const saturdays = { when: 'notice', notice: 10, weekdays: ['6'] } as const
    const off = ['2027-01-16']
    const days = openDays({ ...saturdays, weekdays: ['6'] }, off, '2027-01-01')
    expect(days.slice(0, 2)).toEqual(['2027-01-23', '2027-01-30'])
    const sent = openDays({ ...saturdays, weekdays: ['6'] }, off, '2027-01-01', 'deliver')
    expect(sent.slice(0, 2)).toEqual(['2027-01-11', '2027-01-12'])
    const listed = {
      when: 'days',
      notice: 2,
      days: [{ date: noon('2027-01-02') }, { date: noon('2027-01-05') }],
    } as never
    expect(openDays(listed, [], '2027-01-01')).toEqual(['2027-01-05'])
  })

  it('from before there were hours gets the new days off, and stops what was sold out', async () => {
    const gone = await product({ name: 'Gone', stock: 0 })
    const some = await product({ name: 'Some', stock: 3 })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: {
        closed: [
          { from: noon('2027-12-24'), until: noon('2027-12-26') },
          { from: noon('2027-03-17') },
        ],
      },
    })
    await moveToHours(payload)
    await moveToHours(payload)
    const { off } = await workFor(payload)
    expect(off).toEqual(['2027-03-17', '2027-12-24', '2027-12-25', '2027-12-26'])
    const now = async (id: number) => {
      const { taking, stock } = await payload.findByID({ collection: 'products', id })
      return [taking, stock]
    }
    expect([await now(gone.id), await now(some.id)]).toEqual([
      ['stopped', null],
      ['auto', null],
    ])
  })

  it('adds up in cents', () => {
    const choices = [
      {
        id: 'a',
        label: 'Flavour',
        type: 'pick',
        options: [{ id: 'x', label: 'Biscuit', price: 0.1 }],
      },
      { id: 'b', label: 'Box', type: 'tick', price: 0.2 },
      { id: 'c', label: 'Words', type: 'words', price: 99 },
    ] as Product['choices']
    const sum = basket({ price: 0.7, choices, delivery: 4 }, { a: 'x', b: 'yes', c: 'hi' }, 3, true)
    expect(sum).toMatchObject({ total: 7, now: 7, deposit: 0 })
    expect(sum.extras.map((e) => e.label)).toEqual(['Flavour: Biscuit', 'Box', 'Delivery'])
  })
})

describe('The hours of a week', () => {
  // The Saturday and the Sunday of a week next month.
  const monday = weekOf(later)
  const [saturday, sunday] = [addDays(monday, 5), addDays(monday, 6)]
  const plan = (hours: number | null, more: Plan = {}) =>
    payload.updateGlobal({ slug: 'working-hours', data: { hours, plan: more } })
  const cake = (data: Partial<Product> = {}) =>
    product({
      ...{ name: 'Communion cake', hours: 2, when: 'days' },
      days: [saturday, sunday, addDays(sunday, 1)].map((date) => ({ date: noon(date) })),
      ...data,
    })
  const free = async (date = saturday) => {
    const work = await workFor(payload)
    return mostFor(2, work.hours! - (work.booked[weekOf(date)] ?? 0))
  }
  const inShopNow = async () =>
    (await shopSections(payload)).flatMap((s) =>
      s.products.map(({ name, not }) => (not ? `${name}: ${not}` : name)),
    )

  it('make 24 cakes of 2 hours in 48, due from its Monday to its Sunday', async () => {
    const thing = await cake()
    await expect(start(thing, { quantity: '25', date: saturday })).rejects.toThrow('24 more')
    await start(thing, { quantity: '20', date: saturday })
    // It counts while it is being paid for, and after.
    expect(await free()).toBe(4)
    expect(await finish()).toMatchObject({ hours: 40 })
    expect(await free()).toBe(4)
    await expect(start(thing, { quantity: '5', date: sunday })).rejects.toThrow('4 more')
    await start(thing, { quantity: '4', date: sunday })
    await expect(start(thing, { date: saturday })).rejects.toThrow('fully booked')
    // The Monday after is another week.
    await start(thing, { quantity: '24', date: addDays(sunday, 1) })
  })

  it('are shared with custom orders and classes, but not with cancelled ones', async () => {
    const order = await payload.create({
      collection: 'orders',
      data: { title: 'Wedding cake', dueDate: noon(sunday), hours: 30 },
    })
    await payload.create({ collection: 'orders', data: { title: 'No day yet', hours: 9 } })
    await product({
      ...{ name: 'Class', sells: 'class', hours: 4, price: 45 },
      sessions: [{ date: noon(saturday), places: 8 }, { date: noon(addDays(monday, 40)) }],
    })
    expect((await workFor(payload)).booked[monday]).toBe(34)
    expect((await workFor(payload, { except: order.id })).booked[monday]).toBe(4)
    expect(await free()).toBe(7)
    await payload.update({ collection: 'orders', id: order.id, data: { progress: 'cancelled' } })
    expect(await free()).toBe(22)
  })

  it('are shared by what is in one basket', async () => {
    const basket = newBasket()
    const both = [await cake(), await cake({ name: 'Cupcakes', hours: 1.5 })]
    await plan(5)
    await add(basket, both[0], { quantity: '2', date: saturday })
    await add(basket, both[1], { date: sunday })
    const { lines, problems } = await quote(payload, basket)
    expect([lines.length, problems.map(({ name }) => name)]).toEqual([1, ['Cupcakes']])
    await expect(pay(basket)).rejects.toThrow('Cupcakes')
    await plan(5.5)
    await pay(basket)
  })

  it('can differ for one week, and a week off has none', async () => {
    const thing = await cake()
    await plan(48, { weeks: { [monday]: 3 } })
    await expect(start(thing, { quantity: '2', date: saturday })).rejects.toThrow('1 more')
    await start(thing, { quantity: '2', date: addDays(sunday, 1) })
    const off = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    await plan(48, { off, weeks: { [monday]: 60 } })
    await expect(start(thing, { date: saturday })).rejects.toThrow('choose a day')
    await expect(plan(48, { weeks: { [monday]: 200 } })).rejects.toThrow()
    // No limit at all.
    await plan(null)
    await start(thing, { quantity: '50', date: saturday })
  })

  it('decide what is in the shop', async () => {
    await cake({ days: [{ date: noon(saturday) }] })
    await product({ name: 'Any time', when: 'notice', hours: 2 })
    await product({ name: 'No hours', when: 'days', days: [{ date: noon(saturday) }] })
    expect((await inShopNow()).sort()).toEqual(['Any time', 'Communion cake', 'No hours'])
    await plan(48, { weeks: { [monday]: 1 } })
    expect((await inShopNow()).sort()).toEqual(['Any time', 'Communion cake: full', 'No hours'])
  })

  it('give way to what Lisa says about one product', async () => {
    await plan(48, { weeks: { [monday]: 1 }, off: [sunday] })
    const thing = await cake({ taking: 'always' })
    const other = await cake({ name: 'Other', hours: 1 })
    expect((await inShopNow()).sort()).toEqual(['Communion cake', 'Other'])
    // A day off stays one.
    await expect(start(thing, { date: sunday })).rejects.toThrow('choose a day')
    // Its hours still count for everything else.
    const basket = newBasket()
    await add(basket, thing, { quantity: '30', date: saturday })
    await add(basket, other, { date: saturday })
    expect((await quote(payload, basket)).problems.map(({ name }) => name)).toEqual(['Other'])
    await start(thing, { quantity: '30', date: saturday })
    expect((await finish()).hours).toBe(60)

    await payload.update({ collection: 'products', id: thing.id, data: { taking: 'stopped' } })
    await expect(start(thing, { date: saturday })).rejects.toThrow('cannot be ordered')
    const lesson = await product({
      ...{ name: 'Class', sells: 'class', price: 45, taking: 'stopped' },
      sessions: [{ date: noon(saturday), places: 8 }],
    })
    expect(await comingEvents(payload)).toMatchObject([
      { room: 'Not available', button: 'Details' },
    ])
    const sessions = [{ date: noon(saturday), places: 0 }]
    await payload.update({
      collection: 'products',
      id: lesson.id,
      data: { taking: 'auto', sessions },
    })
    expect((await inShopNow()).sort()).toEqual(['Class: full', 'Communion cake: stopped', 'Other'])
  })
})

describe('Buying', () => {
  it('makes an order with everything that was chosen, once it is paid', async () => {
    const { id, choices } = await product({
      name: 'Communion package',
      price: 145,
      deposit: 25,
      hours: 2,
      when: 'days',
      days: [{ date: noon(addDays(today, 30)) }],
      delivery: 4,
      choices: [
        {
          label: 'Flavour',
          type: 'pick',
          required: true,
          options: [{ label: 'Lemon' }, { label: 'Biscuit', price: 20 }],
        },
        { label: 'Ribbon', type: 'tick', price: 3 },
        { label: 'Name on it', type: 'words' },
        { label: 'Your picture', type: 'picture' },
      ],
    })
    const [flavour, ribbon, words, picture] = choices!
    const image = await sharp({ create: { width: 20, height: 10, channels: 3, background: 'red' } })
      .png()
      .toBuffer()
    await start(
      { id },
      {
        quantity: '2',
        handover: 'deliver',
        address: '1 Main Street',
        date: addDays(today, 30),
        [`choice-${flavour.id}`]: flavour.options![1].id!,
        [`choice-${ribbon.id}`]: 'yes',
        [`choice-${words.id}`]: 'Saoirse',
        [`choice-${picture.id}`]: new File([new Uint8Array(image)], '../../evil.html', {
          type: 'text/html',
        }),
      },
    )
    expect(last().amount_total).toBe(5000)
    // Not an order until it is paid.
    expect((await payload.count({ collection: 'orders' })).totalDocs).toBe(0)

    const order = await finish()
    expect(order).toMatchObject({
      title: '2 × Communion package',
      type: (await typeByKey(payload, 'shop'))!.id,
      price: 290,
      hours: 4,
      deposit: 50,
      handover: 'deliver',
      address: '1 Main Street',
      dueDate: noon(addDays(today, 30)),
      chosen: 'Flavour: Biscuit\nRibbon\nName on it: Saoirse',
      extras: [
        { label: 'Flavour: Biscuit', price: 40 },
        { label: 'Ribbon', price: 6 },
        { label: 'Delivery', price: 4 },
      ],
    })
    expect(sums(order, await paymentsOf(payload, order.id))).toMatchObject({
      total: 340,
      paid: 50,
      owed: 290,
    })
    expect(
      await payload.findByID({ collection: 'customers', id: order.customer as number }),
    ).toMatchObject({ name: 'Aoife Murphy', email: 'aoife@example.ie', phone: '087 1' })
    const [file] = (await payload.find({ collection: 'private-files' })).docs
    expect(file).toMatchObject({ mimeType: 'image/jpeg', width: 20 })
    expect(file.filename).toMatch(/^customer-\w+\.jpg$/)
    expect(order.pictures).toEqual([file.id])
  })

  it('refuses what was not filled in, or was made up', async () => {
    const { id, choices } = await product({
      when: 'notice',
      notice: 10,
      choices: [
        { label: 'Colour', type: 'pick', required: true, options: [{ label: 'Gold' }] },
        { label: 'Photo', type: 'picture' },
      ],
    })
    const [colour, photo] = choices!
    const good = { date: addDays(today, 12), [`choice-${colour.id}`]: colour.options![0].id! }
    const bad: [Record<string, string | Blob>, string][] = [
      [{ [`choice-${colour.id}`]: 'made-up' }, 'Colour'],
      [{ date: addDays(today, 2) }, 'choose a day'],
      [{ date: '' }, 'choose a day'],
      [{ quantity: '-1' }, 'how many'],
      [{ quantity: '1.5' }, 'how many'],
      [{ email: 'nobody' }, 'email'],
      [{ name: ' ' }, 'name'],
      [{ phone: '' }, 'phone'],
      [{ terms: '' }, 'terms'],
      [{ product: '999999' }, 'cannot be ordered'],
      [{ product: 'x' }, 'cannot be ordered'],
      [
        { [`choice-${photo.id}`]: new File(['<script>'], 'x.jpg', { type: 'image/jpeg' }) },
        'not a picture',
      ],
    ]
    for (const [change, words] of bad) {
      await expect(start({ id }, { ...good, ...change }), words).rejects.toThrow(words)
    }
    expect(await waiting()).toBe(0)
    await start({ id }, good)
    // Not offered, so not delivered.
    await start({ id }, { ...good, handover: 'deliver', address: 'x' })
    expect(last().amount_total).toBe(850)
    for (const data of [{ hidden: true }, { hidden: false, sells: 'ask' as const }]) {
      await payload.update({ collection: 'products', id, data })
      await expect(start({ id }, good)).rejects.toThrow('cannot be ordered')
    }
  })

  it('never sells more than there are, even to people at the same moment', async () => {
    const item = await scarce(3)
    const tries = await Promise.allSettled([1, 2, 3, 4, 5].map(() => start(item)))
    expect(tries.filter(({ status }) => status === 'fulfilled')).toHaveLength(3)
    await expect(start(item)).rejects.toThrow('fully booked')
    // Half an hour later nobody has paid.
    await age(32)
    await expect(start(item, { quantity: '3' })).resolves.toContain('http')
  })

  it('going back lets go of it, unless it was paid', async () => {
    const item = await scarce(1)
    await start(item)
    await expect(start(item)).rejects.toThrow('fully booked')
    expect(await cancelCheckout(payload, tokenOf())).toBe('/basket')
    expect(last().status).toBe('expired')
    await start(item)
    stripe.pay(last().id)
    const token = tokenOf()
    expect(await cancelCheckout(payload, token)).toBe(`/shop/thanks/${token}`)
    expect((await payload.count({ collection: 'orders' })).totalDocs).toBe(1)
    expect(await cancelCheckout(payload, 'x'.repeat(32))).toBe('/basket')
  })

  it('later records what was paid unseen, and removes the rest', async () => {
    const item = await product({})
    await start(item)
    const expired = last()
    await start(item)
    stripe.pay(last().id)
    await start(item)
    const bank = last()
    Object.assign(stripe.pay(bank.id), { payment_status: 'unpaid' })
    expired.status = 'expired'
    await age(60)
    await sweepCheckouts(payload)
    expect((await payload.count({ collection: 'orders' })).totalDocs).toBe(1)
    expect(await checkoutByToken(payload, tokenOf(expired))).toBeUndefined()
    // The bank may still confirm this one.
    expect(await checkoutByToken(payload, tokenOf(bank))).toBeDefined()
  })

  it('gives the files only to who paid, and only its own', async () => {
    const file = (name: string) =>
      payload.create({
        collection: 'private-files',
        data: {},
        file: {
          data: Buffer.from(`%PDF-1.4 ${name}`),
          name,
          mimetype: 'application/pdf',
          size: 20,
        },
      })
    const [bought, other] = [await file('bakes.pdf'), await file('other.pdf')]
    const pack = await product({ sells: 'download', price: 10, files: [bought.id] })
    await start(pack, { phone: '', quantity: '7' })
    expect(last().amount_total).toBe(1000)
    const order = await finish()
    expect(order.progress).toBe('finished')

    const get = (token: string, id: number) =>
      download(new Request('http://site/x'), {
        params: Promise.resolve({ token, file: String(id) }),
      })
    const response = await get(order.token!, bought.id)
    expect(await response.text()).toContain('bakes.pdf')
    expect(response.headers.get('content-disposition')).toContain('attachment')
    expect((await get(order.token!, other.id)).status).toBe(404)
    expect((await get('x'.repeat(32), bought.id)).status).toBe(404)
    await payload.create({
      collection: 'payments',
      data: { order: order.id, amount: -10, how: 'other', date: noon(today) },
    })
    expect((await get(order.token!, bought.id)).status).toBe(404)

    const seen = await payload.find({ collection: 'products', overrideAccess: false })
    expect(seen.docs[0].files).toEqual([bought.id])
    await expect(
      payload.find({ collection: 'private-files', overrideAccess: false }),
    ).rejects.toThrow()
    expect(fs.existsSync(path.join(folders['private-files'], bought.filename!))).toBe(true)
  })
})

describe('Classes', () => {
  const lesson = () =>
    product({
      name: 'Cupcake class',
      sells: 'class',
      price: 45,
      sessions: [
        { date: noon(addDays(today, 5)), time: '10am', places: 3 },
        { date: noon(addDays(today, -5)), places: 3 },
      ],
      choices: [{ label: 'Goody bag', type: 'tick', price: 10 }],
    })

  it('books places with extras, until the date is full', async () => {
    const item = await lesson()
    const [date, passed] = item.sessions!
    await expect(start(item, { session: passed.id! })).rejects.toThrow('choose a date')
    await start(item, {
      session: date.id!,
      quantity: '2',
      [`choice-${item.choices![0].id}`]: 'yes',
    })
    expect(last().amount_total).toBe(11000)
    await expect(start(item, { session: date.id!, quantity: '2' })).rejects.toThrow('Only 1 place')
    const order = await finish()
    expect(order).toMatchObject({
      title: 'Cupcake class',
      type: (await typeByKey(payload, 'class'))!.id,
      quantity: 2,
      handover: 'attend',
      dueTime: '10am',
      deposit: 0,
    })
    expect(await classDays(payload, today)).toMatchObject([{ taken: 2, places: 3 }])
    await expect(start(item, { session: date.id!, quantity: '2' })).rejects.toThrow('Only 1 place')

    // Cancelling frees the places.
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { progress: 'cancelled' },
    })
    await start(item, { session: date.id!, quantity: '3' })
    await expect(start(item, { session: date.id! })).rejects.toThrow('full')
  })
})

describe('Emails to customers', () => {
  const order = async (data: Partial<Order> = {}, email: string | null = 'a@example.ie') => {
    const customer = await payload.create({
      collection: 'customers',
      data: { name: 'Aoife Murphy', email },
    })
    return payload.create({
      collection: 'orders',
      data: {
        title: 'Unicorn cake',
        customer: customer.id,
        price: 125,
        dueDate: noon(addDays(today, 5)),
        ...data,
      },
      depth: 0,
    })
  }

  it('fills in the words, and never sends the same one twice', async () => {
    const { id, token } = await order()
    const both = await Promise.all([1, 2].map(() => emailCustomer(payload, id, 'balance', 'k')))
    expect(both.sort()).toEqual(['already', 'none'])
    const { docs } = await payload.find({ collection: 'sent-emails' })
    expect(docs).toHaveLength(1)
    expect(docs[0].to).toBe('a@example.ie')
    expect(docs[0].text).toMatch(/^Hello Aoife,\n\n.*€125 is still to be paid for Unicorn cake/s)
    expect(docs[0].text).toContain(`/pay/${token}`)
    expect(docs[0].text).not.toMatch(/[{}]/)
    const { id: without } = await order({}, null)
    expect(await emailCustomer(payload, without, 'link', 'k2')).toBe('no address')
  })

  it('knows which reminders are due', async () => {
    const made = { ...(await order()), createdAt: noon(addDays(today, -20)) }
    const kinds = (change: Partial<Order>, owed = 100, on = today) =>
      remindersFor({ ...made, ...change }, owed, { balance: 7, soon: 2 }, on).map((r) => r.kind)
    expect(kinds({})).toEqual(['balance'])
    expect(kinds({}, 0)).toEqual([])
    expect(kinds({}, 0, addDays(today, 3))).toEqual(['soon'])
    expect(kinds({}, 100, addDays(today, 4))).toEqual(['balance', 'soon'])
    expect(kinds({}, 100, addDays(today, 6))).toEqual([])
    expect(kinds({}, 100, addDays(today, -3))).toEqual([])
    expect(kinds({ noReminders: true })).toEqual([])
    expect(kinds({ progress: 'finished' })).toEqual([])
    expect(kinds({ dueDate: null })).toEqual([])
    expect(kinds({ createdAt: new Date().toISOString() })).toEqual([])
    // Two weeks before a wedding.
    expect(kinds({ balanceBefore: 14, dueDate: noon(addDays(today, 20)) })).toEqual(['balance'])
  })

  it('sends reminders in the day, once, and only when turned on', async () => {
    const { id } = await order()
    const old = noon(addDays(today, -20))
    await payload.db.pool.query('update orders set created_at = $1 where id = $2', [old, id])
    const at = (hour: number) => new Date(`${today}T${String(hour).padStart(2, '0')}:30:00Z`)
    const set = (on: boolean) =>
      payload.updateGlobal({
        slug: 'customer-emails',
        data: { balance: { on, days: 7 }, soon: { on: false } },
      })
    await set(false)
    expect(await sendReminders(payload, at(12))).toBe(0)
    await set(true)
    expect(await sendReminders(payload, at(3))).toBe(0)
    expect(await sendReminders(payload, at(12))).toBe(1)
    expect(await sendReminders(payload, at(13))).toBe(0)
    await set(false)
  })

  it('nothing about a customer is left once they are deleted', async () => {
    const { id, customer } = await order({ chosen: 'Name on it: Aoife' })
    await emailCustomer(payload, id, 'link', 'k3')
    await payload.delete({ collection: 'customers', id: customer as number })
    expect((await payload.count({ collection: 'sent-emails' })).totalDocs).toBe(0)
    expect((await payload.findByID({ collection: 'orders', id })).chosen).toBeNull()
  })
})
