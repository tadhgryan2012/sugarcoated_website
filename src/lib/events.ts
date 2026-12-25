import type { Payload } from 'payload'

import type { Media, Page, Product } from '@/payload-types'

import { day, todayInIreland } from './orders'
import { left } from './places'
import { addressOf, booking, comingSessions, eventPrice, inShop, missing } from './shop'

/** One date of an event, as a list of them shows it. */
export type ComingEvent = {
  id: string
  name: string
  href: string
  date: string
  time?: string | null
  place?: string | null
  text?: string | null
  price?: string
  /** How much room there is, if that is worth saying. */
  room?: string
  button: string
  picture?: { url: string; width?: number | null; height?: number | null } | null
}

const few = 5

/** Every date still to come of everything that has dates, soonest first. */
export async function comingEvents(payload: Payload): Promise<ComingEvent[]> {
  const { docs } = await payload.find({
    collection: 'products',
    where: { sells: { equals: 'class' }, hidden: { not_equals: true } },
    depth: 1,
    pagination: false,
  })
  const today = todayInIreland()
  const list = async (product: Product) => {
    const booked = booking(product) !== 'none'
    const image = product.image as Media | null | undefined
    return Promise.all(
      comingSessions(product, today).map(async ({ id, date, time }) => {
        const still = booked && !missing(product, today) ? await left(payload, product, id!) : null
        const stopped = booked && product.taking === 'stopped'
        const full = still !== null && still < 1
        return {
          id: id!,
          name: product.name,
          href: addressOf(product),
          date: day(date)!,
          time,
          place: product.place,
          text: product.description,
          price: eventPrice(product),
          room: stopped
            ? 'Not available'
            : full
              ? 'Fully booked'
              : still !== null && still <= few
                ? `${still} ${still === 1 ? 'place' : 'places'} left`
                : undefined,
          button: booked && !full && !stopped && !missing(product, today) ? 'Book' : 'Details',
          picture:
            typeof image === 'object' && image?.url
              ? { url: image.url, width: image.width, height: image.height }
              : null,
        }
      }),
    )
  }
  const found = await Promise.all(docs.filter((product) => inShop(product, today)).map(list))
  return found.flat().sort((a, b) => a.date.localeCompare(b.date))
}

/** Those same dates, only if a page has a list of them on it. */
export const eventsFor = (payload: Payload, rows: Page['rows']) =>
  rows?.some((row) =>
    row.columns?.some((column) => column.blocks?.some(({ blockType }) => blockType === 'events')),
  )
    ? comingEvents(payload)
    : undefined
