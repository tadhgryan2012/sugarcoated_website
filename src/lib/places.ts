import type { Payload } from 'payload'

import type { Order, Product } from '@/payload-types'

import { comingSessions } from './shop'
import type { Req } from './transaction'

/** How long someone has to pay, during which nobody else can take their place. */
export const holdMinutes = 31

/** How many people have a place, for each date of these classes, by the id of the date. */
export async function placesTaken(payload: Payload, products: number[], req?: Req) {
  const taken = new Map<string, number>()
  if (!products.length) return taken
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      product: { in: products },
      session: { exists: true },
      progress: { not_equals: 'cancelled' },
    },
    select: { session: true, quantity: true },
    depth: 0,
    pagination: false,
    req,
  })
  for (const { session, quantity } of docs as Pick<Order, 'session' | 'quantity'>[]) {
    taken.set(session!, (taken.get(session!) ?? 0) + (quantity ?? 1))
  }
  return taken
}

type Asking = {
  /** The checkout asking, which counts itself and those before it. */
  upTo?: number
  /** The basket asking, which does not stand in its own way. */
  mine?: string
}

/** How many are being paid for right now, for a product or one date of a class. */
async function held(
  payload: Payload,
  product: number,
  session: string | undefined,
  { upTo, mine }: Asking,
) {
  const { docs } = await payload.find({
    collection: 'checkouts',
    where: {
      product: { equals: product },
      made: { exists: false },
      createdAt: { greater_than: new Date(Date.now() - holdMinutes * 60_000).toISOString() },
      ...(session && { session: { equals: session } }),
      ...(mine && { basket: { not_equals: mine } }),
      ...(upTo && { id: { less_than_equal: upTo } }),
    },
    depth: 0,
    pagination: false,
  })
  return docs.reduce((sum, { quantity }) => sum + quantity, 0)
}

/** How many can still be had, or nothing when there is no limit. */
export async function left(
  payload: Payload,
  product: Product,
  session?: string,
  asking: Asking = {},
): Promise<number | null> {
  if (product.sells === 'class') {
    const date = product.sessions?.find(({ id }) => id === session)
    if (date && typeof date.places !== 'number') return null
    const places = date?.places ?? 0
    const taken = (await placesTaken(payload, [product.id])).get(session ?? '') ?? 0
    return places - taken - (await held(payload, product.id, session, asking))
  }
  if (product.sells === 'download' || typeof product.stock !== 'number') return null
  return product.stock - (await held(payload, product.id, undefined, asking))
}

export type ClassDay = {
  product: Product
  session: string
  date: string
  time?: string | null
  /** Nothing when there is no limit. */
  places?: number | null
  taken: number
}

/** Every date of every class from a day on, with how full it is. */
export async function classDays(payload: Payload, from: string): Promise<ClassDay[]> {
  const { docs } = await payload.find({
    collection: 'products',
    where: { sells: { equals: 'class' } },
    depth: 0,
    pagination: false,
  })
  const taken = await placesTaken(
    payload,
    docs.map(({ id }) => id),
  )
  return docs
    .flatMap((product) =>
      comingSessions(product, from).map(({ id, date, time, places }) => ({
        product,
        session: id!,
        date: date.slice(0, 10),
        time,
        places,
        taken: taken.get(id!) ?? 0,
      })),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}
