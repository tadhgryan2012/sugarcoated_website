import type { CollectionSlug, Payload, Where } from 'payload'

import { addDays, todayInIreland } from '../lib/orders'
import type { GiftCard, Order, Payment, Product } from '../payload-types'
import { upload } from '../seed/upload'

/** How made-up things are told apart from real ones, so that they can all be taken away again. */
const domain = '@sample.example'
const slug = 'sample-'
const mark = 'Sample'
const letter = 'Sample newsletter: what is on this month'
const oldLetter = 'Sample newsletter: already sent'
const group = 'Weddings (sample)'

const noon = (days: number) => `${addDays(todayInIreland(), days)}T12:00:00.000Z`

/** Takes away everything that was made up, and nothing else. */
export async function removeSample(payload: Payload) {
  const idsOf = async (collection: CollectionSlug, where: Where) =>
    (await payload.find({ collection, where, depth: 0, pagination: false })).docs.map(
      ({ id }) => id as number,
    )
  const customers = await idsOf('customers', { email: { like: `%${domain}` } })
  const orders = await idsOf('orders', { customer: { in: customers } })
  const cards = await idsOf('gift-cards', { note: { equals: mark } })
  if (orders.length || cards.length) {
    const where: Where = { or: [{ order: { in: orders } }, { giftCard: { in: cards } }] }
    await payload.delete({ collection: 'payments', where })
  }
  if (orders.length) {
    await payload.delete({ collection: 'sent-emails', where: { order: { in: orders } } })
    await payload.delete({ collection: 'gift-cards', where: { order: { in: orders } } })
    await payload.delete({ collection: 'orders', where: { id: { in: orders } } })
  }
  await payload.delete({ collection: 'gift-cards', where: { note: { equals: mark } } })
  if (customers.length) {
    await payload.delete({ collection: 'customers', where: { id: { in: customers } } })
  }
  await payload.delete({ collection: 'newsletters', where: { title: { in: [letter, oldLetter] } } })
  await payload.delete({ collection: 'tags', where: { name: { equals: group } } })
  await payload.delete({ collection: 'discounts', where: { code: { equals: 'SAMPLE10' } } })
  // Products start with it, and nothing else is called that.
  const made = await payload.find({
    collection: 'products',
    where: { slug: { like: slug } },
    depth: 0,
    pagination: false,
  })
  for (const product of made.docs) {
    if (product.slug?.startsWith(slug)) {
      await payload.delete({ collection: 'products', id: product.id })
    }
  }
}

/** Made-up customers, enquiries, orders and products, to see how it all looks when it is in use. */
export async function addSample(payload: Payload) {
  await removeSample(payload)

  const section = async (address: string) =>
    (
      await payload.find({
        collection: 'shop-sections',
        where: { slug: { equals: address } },
        depth: 0,
      })
    ).docs.map(({ id }) => id)
  const types: Record<string, number> = {}
  for (const { id, seedKey } of (
    await payload.find({ collection: 'product-types', pagination: false, depth: 0 })
  ).docs) {
    if (seedKey) types[seedKey] = id
  }
  const product = async (name: string, data: Partial<Product>) =>
    payload.create({
      collection: 'products',
      data: {
        name,
        slug: slug + name.toLowerCase().replace(/[^a-z]+/g, '-'),
        ...data,
      } as Product,
      depth: 0,
    })
  const picture = (file: string, alt: string) => upload(payload, { file, alt })

  const cupcakes = await product('Dozen cupcakes', {
    sells: 'item',
    price: 45,
    hours: 2,
    notice: 3,
    weekdays: ['4', '5', '6'],
    ways: ['collect', 'deliver'],
    delivery: 10,
    sections: await section('cakes-and-cupcakes'),
    image: await picture('2020-08-christening-baby-shower9.jpg', 'Cupcakes'),
    description: 'Twelve cupcakes, in the flavour you like.',
    choices: [
      {
        label: 'Flavour',
        type: 'pick',
        required: true,
        options: [{ label: 'Vanilla' }, { label: 'Chocolate' }, { label: 'Red velvet', price: 5 }],
      },
      { label: 'Words on top', type: 'words', help: 'Up to 20 letters' },
      { label: 'Gift box', type: 'tick', price: 3.5 },
    ],
  })
  await product('Christmas cake', {
    sells: 'item',
    price: 55,
    deposit: 20,
    notice: 7,
    hours: 3,
    showFrom: noon(-30),
    showUntil: noon(30),
    sections: await section('cakes-and-cupcakes'),
    image: await picture('2020-08-fruitcake.jpg', 'Fruit cake'),
    description: 'A seasonal one: it leaves the shop by itself.',
  })
  const lesson = await product('Cupcake decorating class', {
    sells: 'class',
    price: 45,
    hours: 4,
    sections: await section('workshops'),
    image: await picture('2020-08-christening-baby-shower1.jpg', 'Decorated cakes'),
    description: 'An evening of piping and flowers, for beginners.',
    sessions: [
      { date: noon(6), time: '7pm to 9pm', places: 8 },
      { date: noon(20), time: '7pm to 9pm', places: 8 },
    ],
    choices: [{ label: 'Goody bag', type: 'tick', price: 10 }],
  })

  await product('Free sugar flower evening', {
    sells: 'class',
    price: 0,
    description: 'Free, but the places are counted.',
    sessions: [{ date: noon(10), time: '7pm to 8pm', places: 12 }],
  })
  await product('Bake along in the hall', {
    sells: 'class',
    booking: 'place',
    price: 12,
    place: 'The parish hall, Ardfinnan',
    description: 'Booked here, paid at the door, for as many as come.',
    sessions: [{ date: noon(16), time: '2pm to 4pm' }],
  })
  await product('Farmers’ market', {
    sells: 'class',
    booking: 'none',
    place: 'Cahir Castle car park',
    description: 'Come and say hello. Nobody has to book.',
    sessions: [
      { date: noon(4), time: '9am to 1pm' },
      { date: noon(11), time: '9am to 1pm' },
    ],
  })

  const people = [
    ['Aoife Murphy', 'instagram', '085 000 0001'],
    ['Brian Kelly', 'whatsapp', '085 000 0002'],
    ['Ciara Walsh', 'email', '085 000 0003'],
    ['Declan Byrne', 'phone', '085 000 0004'],
    ['Emma Ryan', 'whatsapp', '085 000 0005'],
    ['Fionn Doyle', 'facebook', '085 000 0006'],
  ] as const
  // Whoever has a wedding cake below gets it by themselves.
  await payload.create({ collection: 'tags', data: { name: group, types: [types.wedding] } })
  const customers: Record<string, number> = {}
  for (const [name, reachedBy, phone] of people) {
    const first = name.split(' ')[0]
    const email = first.toLowerCase() + domain
    const notes = first === 'Aoife' ? 'Her daughter is allergic to nuts.' : undefined
    const data = {
      name,
      reachedBy,
      phone,
      email,
      notes,

      newsletter: first !== 'Declan',
    }
    customers[first] = (await payload.create({ collection: 'customers', data })).id
  }

  const order = async (
    who: string,
    title: string,
    days: number,
    data: Partial<Order>,
    paid: [number, Payment['how'], number?][] = [],
  ) => {
    const made = await payload.create({
      collection: 'orders',
      data: { title, customer: customers[who], dueDate: noon(days), ...data },
      depth: 0,
    })
    for (const [amount, how, ago = 3] of paid) {
      const payment = { order: made.id, amount, how, date: noon(-ago) }
      await payload.create({ collection: 'payments', data: payment })
    }
    return made
  }

  // Something of everything on the first screen.
  await order(
    'Brian',
    'Two football cake toppers',
    0,
    { type: types.shop, hours: 1, dueTime: '4pm', price: 17, deposit: 0, progress: 'ready' },
    [[17, 'website']],
  )
  await order(
    'Aoife',
    'Unicorn cake, 8 inch',
    -1,
    {
      price: 95,
      hours: 6,
      deposit: 25,
      progress: 'making',
      details: 'Vanilla sponge, no nuts. Pastel colours.',
    },
    [[25, 'website', 14]],
  )
  await order(
    'Ciara',
    'Communion cake',
    3,
    {
      price: 145,
      hours: 8,
      deposit: 25,
      handover: 'deliver',
      address: '1 Main Street, Clonmel',
      dueTime: '10am',
      extras: [{ label: 'Delivery', price: 15 }],
    },
    [
      [25, 'bank', 20],
      [135, 'cash', 1],
    ],
  )
  await order('Declan', 'Dinosaur party for 10', 12, {
    type: types.party,
    hours: 5,
    price: 250,
    deposit: 50,
    handover: 'attend',
    dueTime: '2pm',
  })
  await order(
    'Emma',
    'Three-tier wedding cake',
    45,
    {
      type: types.wedding,
      price: 650,
      hours: 30,
      deposit: 100,
      handover: 'deliver',
      address: 'The venue, Cahir',
      details: 'White, with sugar roses. Tasting done.',
    },
    [[100, 'bank', 30]],
  )
  await order('Aoife', 'Rainbow cake', 14, {
    price: 85,
    hours: 5,
    handover: 'choose',
    deliveryPrice: 12,
    details: 'Has not said yet whether it is collected or delivered.',
  })
  await order('Fionn', '40th birthday cake', 9, {
    details: 'Asked on Facebook. Price not agreed yet.',
  })
  await order(
    'Brian',
    'Retirement cake',
    -20,
    { price: 80, hours: 4, deposit: 25, progress: 'finished' },
    [
      [25, 'website', 35],
      [55, 'card', 20],
    ],
  )
  await order('Emma', 'Cancelled cupcakes', 4, { price: 45, progress: 'cancelled' })
  await order(
    'Ciara',
    '2 × Dozen cupcakes',
    5,
    {
      type: types.shop,
      product: cupcakes.id,
      chosen: 'Flavour: Red velvet\nWords on top: Happy birthday',
      price: 90,
      hours: 4,
      deposit: 0,
      extras: [
        { label: 'Flavour: Red velvet', price: 10 },
        { label: 'Discount SAMPLE10', price: -10 },
      ],
    },
    [[90, 'website', 2]],
  )

  const [first, second] = lesson.sessions!
  const booking = (
    who: string,
    session: typeof first,
    days: number,
    quantity: number,
    paid: boolean,
  ) =>
    order(
      who,
      lesson.name,
      days,
      {
        type: types.class,
        product: lesson.id,
        session: session.id,
        quantity,
        dueTime: session.time,
        handover: 'attend',
        price: 45 * quantity,
        deposit: 0,
      },
      paid ? [[45 * quantity, 'website', 2]] : [],
    )
  await booking('Aoife', first, 6, 2, true)
  await booking('Emma', first, 6, 4, true)
  await booking('Fionn', first, 6, 1, false)
  await booking('Ciara', second, 20, 1, true)

  const enquiry = async (who: string, form: string, answers: [string, string][]) => {
    const [name, , phone] = people.find(([full]) => full.startsWith(who))!
    const all = [
      ['Name', name],
      ['Email', who.toLowerCase() + domain],
      ['Phone', phone],
      ...answers,
    ]
    await payload.create({
      collection: 'form-entries',
      data: {
        summary: name,
        form,
        customer: customers[who],
        answers: all.map(([question, answer]) => ({ question, answer })),
      },
    })
  }
  await enquiry('Declan', 'Contact', [
    ['Message', 'Could you make a tractor cake for a 5-year-old?'],
  ])
  await enquiry('Fionn', 'Celebration cakes', [
    ['Message', 'Lemon cake for about 20 people, something with books.'],
  ])

  // One bought in the shop and partly spent, one sold by hand.
  const gift = await order(
    'Brian',
    'Digital Gift Card €50',
    0,
    {
      type: types.gift,
      price: 50,
      deposit: 0,
      progress: 'finished',
      dueDate: null,
      chosen: 'For: Mam\nMessage: Happy birthday!',
    },
    [[50, 'website', 8]],
  )
  const card = (data: Partial<GiftCard>) =>
    payload.create({
      collection: 'gift-cards',
      data: { note: mark, ...data } as GiftCard,
      depth: 0,
    })
  const bought = await card({
    value: 50,
    code: 'SAMPLE-GIFT-50',
    to: 'Mam',
    from: 'Brian',
    message: 'Happy birthday!',
    order: gift.id,
  })
  await card({ value: 100, code: 'SAMPLE-GIFT-100', to: 'Sold at a market' })
  const spent = await order('Aoife', 'Edible image, A4', 2, {
    type: types.shop,
    price: 12,
    deposit: 0,
  })
  await payload.create({
    collection: 'payments',
    data: { order: spent.id, amount: 12, how: 'giftcard', giftCard: bought.id, date: noon(-1) },
  })
  await payload.create({
    collection: 'discounts',
    data: { code: 'SAMPLE10', kind: 'percent', off: 10 },
  })

  const words = (text: string, looks: object = {}) => ({
    blockType: 'richText',
    ...looks,
    content: {
      root: {
        ...{ type: 'root', direction: null, format: '', indent: 0, version: 1 },
        children: [
          {
            ...{ type: 'paragraph', direction: null, format: '', indent: 0, version: 1 },
            children: [{ type: 'text', text, format: 0, version: 1 }],
          },
        ],
      },
    },
  })
  const { image } = await payload.findByID({ collection: 'products', id: lesson.id, depth: 0 })
  await payload.create({
    collection: 'newsletters',
    data: {
      title: letter,
      rows: [
        {
          columns: [
            {
              blocks: [
                words('What is on this month', { level: '1', font: 'heading', align: 'center' }),
                { blockType: 'gallery', images: [{ image }], width: 'medium' },
                words('Hello! The oven is on and there are new classes to book.'),
                { blockType: 'button', label: 'See the shop', href: '/shop' },
              ],
            },
          ],
        },
        {
          background: 'blush',
          columns: [
            {
              blocks: [
                words('Come along', { level: '2', font: 'heading' }),
                { blockType: 'events', most: '3' },
              ],
            },
          ],
        },
      ],
    } as never,
  })

  // One that went out last week. Some have opened it.
  const old = await payload.create({
    collection: 'newsletters',
    data: {
      title: oldLetter,
      rows: [{ columns: [{ blocks: [words('Thank you for a lovely year.')] }] }],
    } as never,
  })
  await payload.update({
    collection: 'newsletters',
    id: old.id,
    data: { state: 'sent', sentAt: noon(-7) },
  })
  for (const [who, opened] of [
    ['Aoife', -7],
    ['Brian', 0],
    ['Ciara', -6],
    ['Emma', -7],
  ] as const) {
    const customer = customers[who]
    await payload.create({
      collection: 'newsletter-sends',
      data: {
        ...{ newsletter: old.id, customer, key: `${old.id}-${customer}`, state: 'sent' },
        openedAt: opened ? noon(opened) : null,
      },
    })
  }
}
