// @vitest-environment node
import fs from 'fs'
import path from 'path'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as download } from '@/app/api/download/[token]/[file]/route'
import { privateFolder } from '@/collections/PrivateFiles'
import {
  checkoutByToken,
  cancelCheckout,
  settle,
  startCheckout,
  sweepCheckouts,
} from '@/lib/checkout'
import { emailCustomer, remindersFor, sendReminders } from '@/lib/customerEmails'
import { addDays, sums, todayInIreland } from '@/lib/orders'
import { paymentsOf } from '@/lib/payments'
import { classDays } from '@/lib/places'
import { basket, inShop, missing, openDays, shopSections } from '@/lib/shop'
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
    ...(['sent-emails', 'checkouts', 'payments', 'orders', 'customers'] as const),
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
const person = { name: 'Aoife Murphy', email: 'Aoife@example.ie', phone: '087 1', terms: 'on' }
const form = (values: Record<string, string | Blob>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries({ ...person, ...values })) data.set(name, value)
  return data
}
const start = ({ id }: { id: number }, more: Record<string, string | Blob> = {}) =>
  startCheckout(payload, form({ product: String(id), ...more }))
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
  await clear()
  expect(await connect(payload, 'sk_test_good1234567890')).toBeNull()
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await payload.updateGlobal({ slug: 'card-payments', data: { key: null, ending: null } })
  await payload.updateGlobal({ slug: 'shop-settings', data: { closed: [] } })
  stripe.close()
  vi.unstubAllEnvs()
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
    const off = [{ from: noon('2027-01-16') }]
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

describe('Buying', () => {
  it('makes an order with everything that was chosen, once it is paid', async () => {
    const { id, choices } = await product({
      name: 'Communion package',
      price: 145,
      deposit: 25,
      stock: 5,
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
      kind: 'product',
      price: 290,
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
    expect((await payload.findByID({ collection: 'products', id })).stock).toBe(3)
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
    const item = await product({ stock: 3 })
    const tries = await Promise.allSettled([1, 2, 3, 4, 5].map(() => start(item)))
    expect(tries.filter(({ status }) => status === 'fulfilled')).toHaveLength(3)
    await expect(start(item)).rejects.toThrow('sold out')
    // Half an hour later nobody has paid.
    await age(32)
    await expect(start(item, { quantity: '3' })).resolves.toContain('http')
  })

  it('going back lets go of it, unless it was paid', async () => {
    const item = await product({ stock: 1, slug: 'one-left' })
    await start(item)
    await expect(start(item)).rejects.toThrow('sold out')
    expect(await cancelCheckout(payload, tokenOf())).toBe('/product/one-left')
    expect(last().status).toBe('expired')
    await start(item)
    stripe.pay(last().id)
    const token = tokenOf()
    expect(await cancelCheckout(payload, token)).toBe(`/shop/thanks/${token}`)
    expect((await payload.count({ collection: 'orders' })).totalDocs).toBe(1)
    expect(await cancelCheckout(payload, 'x'.repeat(32))).toBe('/shop')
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
    expect(fs.existsSync(path.join(privateFolder, bought.filename!))).toBe(true)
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
      kind: 'class',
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
        kind: 'cake',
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
    expect(kinds({ kind: 'wedding', dueDate: noon(addDays(today, 20)) })).toEqual(['balance'])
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
