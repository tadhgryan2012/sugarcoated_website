import type { Payload, PayloadRequest } from 'payload'

import type { Order, Product, ProductType } from '@/payload-types'

type Req = Partial<PayloadRequest>

/** The ways there are to hand something over. The site has to know how each works. */
export const gets = {
  item: 'They collect it, or you deliver it',
  class: 'They come on a date, as to a class or event',
  download: 'They download files',
  gift: 'They get a gift card code',
}
export type Gets = keyof typeof gets

export const orderings = {
  website: 'They buy or book it on the website',
  ask: 'They ask you first, as for a custom cake',
}

export const ways = { collect: 'They collect it', deliver: 'You deliver it' }
export type Way = keyof typeof ways

/** What a product can have besides its price. The rest goes with how people get it. */
export const uses = {
  choices: 'Choices and extras',
  // Hours of work took its place. Kept so that the upgrade can read it.
  stock: 'A number in stock',
}
export type Use = keyof typeof uses

/** What a product keeps of its type, so that its form and the shop need not look it up. */
export type Rules = { gets: Gets; uses: Use[] }

/** What there is to start with. More are made in the admin, and these can be changed there too. */
export const startingTypes = {
  cake: {
    ...{ name: 'Celebration cakes', gets: 'item', ordering: 'ask', deposit: 25 },
    ...{ ways: ['collect'], uses: ['choices'] },
  },
  wedding: {
    ...{ name: 'Wedding cakes', gets: 'item', ordering: 'ask', deposit: 100 },
    ...{ balanceBefore: 14, ways: ['collect'], uses: ['choices'] },
  },
  party: { name: 'Parties', gets: 'class', ordering: 'ask', deposit: 50 },
  class: { name: 'Classes and events', gets: 'class', ordering: 'website', uses: ['choices'] },
  // Agreed with Lisa, unlike a class that anyone can book.
  private: { name: 'Private classes', gets: 'class', ordering: 'ask', deposit: 100 },
  shop: {
    ...{ name: 'Shop items', gets: 'item', ordering: 'website', uses: ['choices'] },
    ...{ ways: ['collect', 'deliver'], delivery: 4 },
  },
  download: { name: 'Recipes and downloads', gets: 'download', ordering: 'website' },
  gift: { name: 'Gift cards', gets: 'gift', ordering: 'website' },
} as const satisfies Record<string, object>
export type TypeKey = keyof typeof startingTypes

/** The site's own products that are of another type than how they are sold would say. */
const ownProducts: Record<string, TypeKey> = {
  'special-communion-package': 'cake',
  'wedding-cakes-made-for-you': 'wedding',
  'birthday-parties': 'party',
  'private-workshops': 'private',
}
const bySells: Record<NonNullable<Product['sells']>, TypeKey> = {
  ...{ item: 'shop', class: 'class', download: 'download', gift: 'gift', ask: 'cake' },
}

export const idOf = (value: unknown) =>
  typeof value === 'object' && value ? (value as { id: number }).id : (value as number)

export async function typeOf(
  payload: Payload,
  value: unknown,
  req?: Req,
): Promise<ProductType | null> {
  const id = idOf(value)
  if (!id) return null
  return payload.findByID({
    collection: 'product-types',
    id,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
}

/** One of the types there were to start with, unless it was deleted. */
export async function typeByKey(payload: Payload, key: string, req?: Req) {
  const { docs } = await payload.find({
    collection: 'product-types',
    where: { seedKey: { equals: key } },
    limit: 1,
    depth: 0,
    req,
  })
  return docs[0] ?? null
}

/** The first in the list, which is what most orders are for. */
export async function firstType(payload: Payload, req?: Req) {
  const { docs } = await payload.find({
    collection: 'product-types',
    where: { retired: { not_equals: true } },
    sort: ['position', 'id'],
    limit: 1,
    depth: 0,
    req,
  })
  return docs[0] ?? null
}

export async function seedTypes(payload: Payload) {
  if ((await payload.count({ collection: 'product-types' })).totalDocs) return 0
  const all = Object.entries(startingTypes)
  for (const [i, [seedKey, data]] of all.entries()) {
    await payload.create({
      collection: 'product-types',
      data: { ...data, seedKey, position: i + 1 } as unknown as ProductType,
    })
  }
  return all.length
}

export const keyFor = (product: Partial<Product>): TypeKey =>
  (product.seedKey && ownProducts[product.seedKey]) || bySells[product.sells ?? 'item']

/**
 * Fills in how a product is sold from its type. One that only says how it is sold, as those from
 * before there were types, gets the type that goes with it.
 */
export async function withType(
  payload: Payload,
  data: Partial<Product>,
  before: Partial<Product> | undefined,
  req?: Req,
) {
  const same = (a: unknown, b: unknown) => (idOf(a) ?? null) === (idOf(b) ?? null)
  const old =
    data.sells &&
    data.sells !== before?.sells &&
    same(data.type, before?.type) &&
    (data.ordering ?? null) === (before?.ordering ?? null)
  let type = await typeOf(payload, data.type, req)
  if (old) {
    data.ordering = data.sells === 'ask' ? 'ask' : 'website'
    if (!type || (data.sells !== 'ask' && type.gets !== data.sells)) {
      type = await typeByKey(payload, keyFor({ ...before, ...data }), req)
      data.type = type?.id ?? null
    }
  }
  if (!type) return data
  data.rules = { gets: type.gets, uses: type.uses ?? [] }
  data.ordering ??= type.ordering ?? 'website'
  data.sells = data.ordering === 'ask' ? 'ask' : type.gets
  if (type.gets === 'item' && !data.ways?.length) {
    // Before there was a choice, a price for delivery was what said it could be delivered.
    data.ways = old && typeof data.delivery === 'number' ? ['collect', 'deliver'] : ['collect']
  }
  return data
}

/** How an order of this type starts. */
export function orderStart(type: ProductType | null): Partial<Order> {
  if (!type || type.gets !== 'item') {
    return { handover: type?.gets === 'class' ? 'attend' : 'collect', deliveryPrice: null }
  }
  const both = type.ways?.includes('deliver') && type.ways.includes('collect')
  return {
    handover: both ? 'choose' : type.ways?.includes('deliver') ? 'deliver' : 'collect',
    deliveryPrice: both ? (type.delivery ?? 0) : null,
  }
}
