import fs from 'fs'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { customerFor } from '@/lib/customers'
import { contactOf, kindOf } from '@/lib/enquiry'
import { orderFromEnquiry } from '@/lib/makeOrder'
import { seedTypes, typeByKey } from '@/lib/productTypes'
import config from '@/payload.config'

let payload: Payload
const everything = { id: { exists: true } }

async function clearOrders(payload: Payload) {
  for (const collection of ['payments', 'orders', 'customers', 'form-entries'] as const) {
    await payload.delete({ collection, where: everything })
  }
}

const enquiry = (answers: Record<string, string>, form = 'Celebration cake enquiry') =>
  payload.create({
    collection: 'form-entries',
    data: {
      summary: answers.Name ?? answers.Email ?? 'Someone',
      form,
      answers: Object.entries(answers).map(([question, answer]) => ({ question, answer })),
    },
  })

describe('Customers, orders and enquiries', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await seedTypes(payload)
    await clearOrders(payload)
  })
  afterAll(() => clearOrders(payload))

  const folder = 'src/seed/content/forms'
  it.each(fs.readdirSync(folder))('%s says who sent it', (file) => {
    const form = JSON.parse(fs.readFileSync(`${folder}/${file}`, 'utf8'))
    const answers = form.fields.map((field: { label: string; type: string }) => ({
      question: field.label,
      answer: field.type === 'email' ? 'Ann@Example.ie' : `<${field.label}>`,
    }))
    const contact = contactOf(answers)
    expect(contact.email).toBe('ann@example.ie')
    expect(contact.name).toMatch(/name/i)
    expect(contact.name).not.toMatch(/child|school|company|message/i)
    if (form.fields.some((field: { type: string }) => field.type === 'tel')) {
      expect(contact.phone).toBeTruthy()
    }
  })

  it('knows the kind of order from the form', () => {
    expect(
      ['Wedding cake enquiry', 'Celebration cake enquiry', 'Party enquiry', 'Contact'].map(kindOf),
    ).toEqual(['wedding', 'cake', 'party', null])
    expect(kindOf('Cupcake workshop sign-up')).toBe('private')
  })

  it('an enquiry becomes one order, for a customer who may be known already', async () => {
    const known = await customerFor(payload, { name: 'Ann', email: 'ann@example.ie' })
    const entry = await enquiry({
      Name: 'Ann Byrne',
      Email: 'ANN@example.ie ',
      'Date of Event': '3rd May',
      'Date of Pickup': 'mid May',
      Flavour: 'Lemon',
    })
    const id = await orderFromEnquiry(payload, entry.id)
    expect(await orderFromEnquiry(payload, entry.id)).toBe(id)

    const order = await payload.findByID({ collection: 'orders', id, depth: 0 })
    expect(order).toMatchObject({ customer: known, wanted: 'mid May', usualDeposit: 25 })
    expect(order.type).toBe((await typeByKey(payload, 'cake'))!.id)
    expect(order.details).toContain('Flavour: Lemon')
    expect(order.token).toMatch(/^[\w-]{32}$/)
    expect(
      await payload.findByID({ collection: 'form-entries', id: entry.id, depth: 0 }),
    ).toMatchObject({ status: 'ordered', order: id, customer: known })
  })

  it('makes an order from an enquiry with no email or date', async () => {
    const entry = await enquiry({ 'Who are you?': 'Someone' }, 'Something new')
    const id = await orderFromEnquiry(payload, entry.id)
    const order = await payload.findByID({ collection: 'orders', id })
    expect(order.customer).toMatchObject({ name: 'Someone', email: null })
    expect(order.title).toBe('Something new')
  })

  it('two customers can be without an email address', async () => {
    const one = await payload.create({ collection: 'customers', data: { name: 'A', email: '' } })
    const two = await payload.create({ collection: 'customers', data: { name: 'B', email: '' } })
    expect([one.email, two.email]).toEqual([null, null])
  })

  it('deleting a customer leaves the amounts but nothing about them', async () => {
    const entry = await enquiry({ Name: 'Una', Email: 'una@example.ie' })
    const id = await orderFromEnquiry(payload, entry.id)
    const { customer } = await payload.update({
      collection: 'orders',
      id,
      data: { title: "Una's cake", price: 90, handover: 'deliver', address: '1 Main St' },
      depth: 0,
    })
    await payload.create({
      collection: 'payments',
      data: { order: id, amount: 25, how: 'cash', date: new Date().toISOString(), note: 'Una' },
    })
    await payload.delete({ collection: 'customers', id: customer as number })

    const order = await payload.findByID({ collection: 'orders', id, depth: 0 })
    expect(order).toMatchObject({ customer: null, price: 90, address: null, details: null })
    const { docs } = await payload.find({
      collection: 'payments',
      where: { order: { equals: id } },
    })
    expect(docs).toMatchObject([{ amount: 25, note: null }])
    expect(JSON.stringify([order, docs])).not.toMatch(/una/i)
    const where = { id: { equals: entry.id } }
    expect((await payload.count({ collection: 'form-entries', where })).totalDocs).toBe(0)
  })

  it('an order with payments is not deleted, and one without gives its enquiry back', async () => {
    const entry = await enquiry({ Name: 'Tom' })
    const id = await orderFromEnquiry(payload, entry.id)
    const payment = await payload.create({
      collection: 'payments',
      data: { order: id, amount: 25, how: 'cash', date: new Date().toISOString() },
    })
    await expect(payload.delete({ collection: 'orders', id })).rejects.toThrow('has payments')
    await payload.delete({ collection: 'payments', id: payment.id })
    await payload.delete({ collection: 'orders', id })
    expect(await payload.findByID({ collection: 'form-entries', id: entry.id })).toMatchObject({
      status: 'new',
      order: null,
    })
  })

  it('strangers get nothing', async () => {
    for (const collection of ['orders', 'customers', 'payments', 'form-entries'] as const) {
      await expect(payload.find({ collection, overrideAccess: false })).rejects.toThrow(
        'not allowed',
      )
    }
    await expect(
      payload.findGlobal({ slug: 'card-payments', overrideAccess: false }),
    ).rejects.toThrow('not allowed')
  })
})
