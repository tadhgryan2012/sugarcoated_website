import type { Payload, Where } from 'payload'

import type { Product, ShopSection } from '@/payload-types'

import { left } from './places'
import { booking, comingSessions, inShop, shopOrder, unavailable, type Unavailable } from './shop'
import type { Work } from './weeks'
import { workFor } from './work'

/** Why it cannot be had now, a class with no places left on any date included. */
export async function whyNot(
  payload: Payload,
  product: Product,
  work: Work,
): Promise<Unavailable | null> {
  const why = unavailable(product, work)
  if (why || product.sells !== 'class') return why
  const dates = comingSessions(product)
  const places = await Promise.all(dates.map(({ id }) => left(payload, product, id!)))
  return places.length && places.every((still) => still !== null && still < 1) ? 'full' : null
}

/** A product, with why it cannot be had now if so. */
export type Shown = Product & { not: Unavailable | null }

export type Filled = ShopSection & { products: Shown[] }

/** The sections that have something in them, each with its products. */
export async function shopSections(payload: Payload, only?: Where): Promise<Filled[]> {
  const [work, sections, products] = await Promise.all([
    workFor(payload),
    payload.find({
      collection: 'shop-sections',
      where: only,
      sort: ['position', 'id'],
      pagination: false,
      depth: 0,
    }),
    payload.find({ collection: 'products', sort: shopOrder, pagination: false, depth: 1 }),
  ])
  // What nobody books is on the page of events, not in the shop.
  const shown = await Promise.all(
    products.docs
      .filter((product) => inShop(product) && booking(product) !== 'none')
      .map(async (product) => ({ ...product, not: await whyNot(payload, product, work) })),
  )
  const idOf = (section: number | ShopSection) =>
    typeof section === 'object' ? section.id : section
  const holds = (product: Product, id: number) => product.sections?.some((s) => idOf(s) === id)
  const filled = sections.docs.map((section) => ({
    ...section,
    products: shown.filter((product) => holds(product, section.id)),
  }))
  // Something in no section must not vanish.
  const rest = only ? [] : shown.filter((product) => !product.sections?.length)
  if (rest.length) {
    filled.push({ id: 0, title: 'More', slug: '', products: rest } as unknown as Filled)
  }
  return filled.filter((section) => section.products.length)
}
