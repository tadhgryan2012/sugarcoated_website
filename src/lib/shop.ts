import type { Product } from '@/payload-types'

import { addDays, day, todayInIreland } from './orders'
import type { Way } from './productTypes'
import { freeIn, mostFor, type Work } from './weeks'

/** The kinds of thing in the shop. Only the last is never paid for there. */
export const sells = {
  item: 'Something you make, to collect or deliver',
  class: 'A class or event, with dates',
  download: 'Files to download, such as recipes',
  gift: 'A gift card',
  ask: 'Something people ask you about first, such as a custom cake',
}
export type Sells = keyof typeof sells

export const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

/** Chosen places first, then the newest. */
export const shopOrder = ['position', '-createdAt']

type Node = { type: string; text?: string; children?: Node[] }

const textOf = (node: Node): string =>
  (node.text ?? '') + (node.children ?? []).map(textOf).join('')

const euro = '€\\s?\\d[\\d.,]*'
const priceLine = new RegExp(`^${euro}(\\s*[–-]\\s*${euro})?$`)

/**
 * The price to show, and the full description without it. The price is the price field, or the
 * price in words or, for older products, a first line such as "€20.00 – €200.00".
 */
export function priceAndDetails({
  price,
  priceWords,
  details,
  sells,
  amounts,
  booking,
}: Pick<Product, 'price' | 'priceWords' | 'details' | 'sells' | 'amounts' | 'booking'>) {
  const gift = sells === 'gift' && amounts?.length ? [...amounts].sort((a, b) => a - b) : null
  const [first, ...rest] = (details?.root.children ?? []) as Node[]
  const line = first ? textOf(first).trim() : ''
  const written = priceLine.test(line)
  return {
    price: gift
      ? [...new Set([gift[0], gift.at(-1)])].map((amount) => `€${amount}`).join(' – ')
      : sells === 'class' && typeof price === 'number'
        ? eventPrice({ sells, price, booking })
        : typeof price === 'number'
          ? `€${price.toFixed(2)}`
          : priceWords || (written ? line : undefined),
    details:
      written && details
        ? ({ ...details, root: { ...details.root, children: rest } } as Product['details'])
        : details,
  }
}

/** Whether visitors see it: not hidden, and in its season. */
export function inShop(
  { hidden, showFrom, showUntil }: Pick<Product, 'hidden' | 'showFrom' | 'showUntil'>,
  today = todayInIreland(),
) {
  return !hidden && !(showFrom && day(showFrom)! > today) && !(showUntil && day(showUntil)! < today)
}

export const addressOf = ({ id, slug }: Pick<Product, 'id' | 'slug'>) => `/product/${slug || id}`

/** How people come to an event. Those from before there was a choice are booked on the website. */
export const bookings = {
  website: 'They book and pay on the website',
  place: 'They book on the website, and pay on the day',
  none: 'No booking: they just come',
}
export type Booking = keyof typeof bookings

export const booking = ({ sells, booking }: Pick<Product, 'sells' | 'booking'>): Booking =>
  (sells === 'class' && booking) || 'website'

/** How something that is made can be got. Older ones only say what delivery costs. */
export const waysOf = ({ ways, delivery }: Partial<Pick<Product, 'ways' | 'delivery'>>): Way[] =>
  ways?.length ? ways : typeof delivery === 'number' ? ['collect', 'deliver'] : ['collect']

/** Whether anything can be asked for by card. If not, it can be booked without Stripe. */
export const takesCard = (product: Pick<Product, 'sells' | 'booking' | 'price' | 'choices'>) =>
  booking(product) === 'website' &&
  Boolean(
    product.price ||
    product.sells === 'gift' ||
    product.choices?.some(({ price, options }) => price || options?.some((o) => o.price)),
  )

/** How many can be had at once. Fewer where nothing is paid, so that nobody takes every place. */
export const mostOf = (product: Pick<Product, 'sells' | 'booking' | 'price' | 'choices'>) =>
  product.sells === 'gift' || (product.sells === 'class' && !takesCard(product)) ? 10 : 50

/** What it costs to come, in words. */
export function eventPrice(product: Pick<Product, 'sells' | 'booking' | 'price'>) {
  const { price } = product
  if (typeof price !== 'number') return undefined
  if (!price) return 'Free'
  const euros = `€${price.toFixed(2).replace(/\.00$/, '')}`
  return booking(product) === 'website' ? `${euros} each` : `${euros} each, paid on the day`
}

export type Session = NonNullable<Product['sessions']>[number]

/** The dates of a class that have not passed, soonest first. */
export const comingSessions = (product: Pick<Product, 'sessions'>, today = todayInIreland()) =>
  (product.sessions ?? [])
    .filter((session) => session.date && day(session.date)! >= today)
    .sort((a, b) => day(a.date)!.localeCompare(day(b.date)!))

/** What stops a product from being ordered on the website, in words for the admin. */
export function missing(product: Partial<Product>, today = todayInIreland()): string | null {
  const kind = product.sells ?? 'item'
  if (kind === 'ask') return product.askLink ? null : 'Add the page its button opens.'
  if (kind === 'gift') return product.amounts?.length ? null : 'Add the amounts people can choose.'
  if (kind === 'class') {
    if (!comingSessions(product as Product, today).length) return 'Add a date that has not passed.'
    if (product.booking === 'none') return null
  }
  if (typeof product.price !== 'number') {
    return kind === 'class' ? 'Add a price, or 0 if it is free.' : 'Add a price.'
  }
  if (kind === 'download' && !product.files?.length) return 'Add the files people get.'
  if (
    kind === 'item' &&
    waysOf(product).includes('deliver') &&
    typeof product.delivery !== 'number'
  ) {
    return 'Add what delivery costs, or 0 if it is free.'
  }
  if (kind === 'item' && product.when === 'days' && !openDays(product, [], today).length) {
    return 'Add a day that has not passed.'
  }
  return null
}

type Dated = Partial<Pick<Product, 'when' | 'notice' | 'weekdays' | 'days'>>

/** The days it can be ready on, for the next half year. */
export function openDays(
  product: Dated,
  /** Days off. */
  off: string[],
  today: string,
  handover: 'collect' | 'deliver' = 'collect',
): string[] {
  const first = addDays(today, product.notice ?? 0)
  if (product.when === 'days') {
    const days = (product.days ?? []).flatMap((item) => day(item.date) ?? [])
    return [...new Set(days)].filter((date) => date >= first && !off.includes(date)).sort()
  }
  if (product.when === 'none') return []
  const chosen = handover === 'collect' ? (product.weekdays ?? []) : []
  return Array.from({ length: 183 }, (_, i) => addDays(first, i)).filter(
    (date) =>
      !off.includes(date) &&
      (!chosen.length ||
        chosen.includes(
          String(new Date(`${date}T12:00:00Z`).getUTCDay()) as (typeof chosen)[number],
        )),
  )
}

/** Lisa's own say over what the hours of the week say. */
export const takings = {
  auto: 'While there are hours free',
  always: 'Always, even when the hours are gone',
  stopped: 'Not at the moment: show it in grey',
}

/** How many there is time for on a day, or nothing when there is no limit. */
export const timeFor = (
  { hours, taking }: Partial<Pick<Product, 'hours' | 'taking'>>,
  work: Work,
  date: string,
) => (taking === 'always' ? null : mostFor(hours, freeIn(work, date)))

/** The days it can be ready on that have time to make one. */
export const freeDays = (
  product: Dated & Partial<Pick<Product, 'hours' | 'taking'>>,
  work: Work,
  today: string,
  handover?: 'collect' | 'deliver',
) =>
  openDays(product, work.off, today, handover).filter((date) => timeFor(product, work, date) !== 0)

export const words = { stopped: 'Not available', full: 'Fully booked' }
/** Why something in the shop cannot be had now: it was stopped, or every week is full. */
export type Unavailable = keyof typeof words

export function unavailable(
  product: Product,
  work: Work,
  today = todayInIreland(),
): Unavailable | null {
  const kind = product.sells ?? 'item'
  if (kind === 'ask' || booking(product) === 'none') return null
  if (product.taking === 'stopped') return 'stopped'
  if (kind !== 'item' || product.when === 'none' || missing(product, today)) return null
  return waysOf(product).some((way) => freeDays(product, work, today, way).length) ? null : 'full'
}

export type Choice = NonNullable<Product['choices']>[number]
/** What was chosen, by the id of the question: the id of an option, a tick or some words. */
export type Chosen = Record<string, string | undefined>
export type Extra = { label: string; price: number }

/** What it all comes to. Used on the page and, for what is really charged, by the server. */
export function basket(
  product: Pick<Product, 'price' | 'deposit' | 'choices' | 'delivery'>,
  chosen: Chosen,
  quantity: number,
  delivered: boolean,
) {
  const extras: Extra[] = (product.choices ?? []).flatMap((choice) => {
    const answer = chosen[choice.id!]
    if (!answer) return []
    const option =
      choice.type === 'pick' ? choice.options?.find(({ id }) => id === answer) : undefined
    const price = choice.type === 'tick' ? choice.price : option?.price
    if (!price) return []
    const label = option ? `${choice.label}: ${option.label}` : choice.label!
    return [{ label, price: price * quantity }]
  })
  if (delivered && product.delivery) extras.push({ label: 'Delivery', price: product.delivery })
  const price = (product.price ?? 0) * quantity
  const cents = (amount: number) => Math.round(amount * 100)
  const total = (cents(price) + extras.reduce((sum, extra) => sum + cents(extra.price), 0)) / 100
  const deposit = Math.min(total, (product.deposit ?? 0) * quantity)
  return { price, extras, total, deposit, now: deposit || total }
}
