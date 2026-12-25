import { randomBytes } from 'crypto'
import type { Payload } from 'payload'

import type { BasketItem, Order, Product } from '@/payload-types'

import { type GiftPart, readCode } from './codes'
import { byKey, day, todayInIreland } from './orders'
import { remake } from './pictures'
import { left } from './places'
import {
  addressOf,
  basket as priceOf,
  booking,
  type Chosen,
  comingSessions,
  type Extra,
  inShop,
  missing,
  mostOf,
  openDays,
  waysOf,
} from './shop'
import { idOf } from './tags'
import type { Req } from './transaction'
import { freeIn, mostFor, round, weekOf } from './weeks'
import { type Asking, workFor } from './work'

/** A reason something cannot be ordered, in words for the customer. */
export class ShopError extends Error {}

export type Gift = { value: number; to?: string; from?: string; message?: string }
type Answers = Record<string, string>

// Far more than a bakery has at once. Stops someone from filling the disk.
const mostKept = 500
const mostInOne = 20
const daysKept = 14

export const isToken = (token?: string | null): token is string => /^[\w-]{32}$/.test(token ?? '')
export const newBasket = () => randomBytes(24).toString('base64url')
const cents = (euros?: number | null) => Math.round((euros ?? 0) * 100)

async function picture(file: File, question: string) {
  const made = await remake(file)
  if (made === 'too large') throw new ShopError(`The picture for "${question}" is too large.`)
  if (made === 'not a picture') {
    throw new ShopError(`The file for "${question}" is not a picture that can be opened.`)
  }
  return made
}

/**
 * Checks everything that was filled in about one thing. The price is worked out here, not taken
 * from the page.
 */
async function read(payload: Payload, product: Product | null, answers: Answers) {
  const text = (name: string, most = 200) => {
    const words = (answers[name] ?? '').trim()
    if (words.length > most) throw new ShopError('One of your answers is too long.')
    return words
  }
  if (
    !product ||
    !inShop(product) ||
    product.sells === 'ask' ||
    product.taking === 'stopped' ||
    missing(product)
  ) {
    throw new ShopError('This cannot be ordered at the moment.')
  }
  const kind = product.sells ?? 'item'
  const way = booking(product)
  if (way === 'none') throw new ShopError('You do not need to book this. Just come along.')
  const today = todayInIreland()

  const quantity = kind === 'download' ? 1 : Number(text('quantity') || 1)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > mostOf(product)) {
    throw new ShopError('Please check how many you want.')
  }

  const chosen: Chosen = {}
  const lines: string[] = []
  for (const choice of kind === 'gift' ? [] : (product.choices ?? [])) {
    const label = choice.label!
    const answer = text(`choice-${choice.id}`, choice.type === 'text' ? 3000 : 300)
    const option =
      choice.type === 'pick' ? choice.options?.find((item) => item.id === answer) : undefined
    const asked = choice.type !== 'pick' || Boolean(choice.options?.length)
    if (choice.type === 'pick' ? option : answer) {
      chosen[choice.id!] = answer
      if (option) lines.push(`${label}: ${option.label}`)
      else if (choice.type === 'tick') lines.push(label)
      else if (choice.type !== 'picture') lines.push(`${label}: ${answer}`)
    } else if (choice.required && choice.type !== 'tick' && asked) {
      throw new ShopError(`Please answer "${label}".`)
    }
  }

  let gift: Gift | undefined
  if (kind === 'gift') {
    const value = Number(text('amount'))
    if (!product.amounts?.includes(value)) throw new ShopError('Please choose an amount.')
    gift = { value }
    for (const [name, label, most] of [
      ['to', 'For', 100],
      ['from', 'From', 100],
      ['message', 'Message', 500],
    ] as const) {
      const words = text(name, most)
      if (words) {
        gift[name] = words
        lines.push(`${label}: ${words}`)
      }
    }
  }

  let due: { hours?: number; dueDate?: string; dueTime?: string | null; session?: string } = {}
  let handover: NonNullable<Order['handover']> = kind === 'class' ? 'attend' : 'collect'
  if (kind === 'item') {
    const ways = waysOf(product)
    handover = ways.find((way) => way === text('handover')) ?? ways[0]
  }
  if (kind === 'class') {
    if (product.place) lines.push(`Where: ${product.place}`)
    const session = comingSessions(product, today).find((item) => item.id === text('session'))
    if (!session) throw new ShopError('Please choose a date.')
    due = { dueDate: session.date, dueTime: session.time, session: session.id! }
  }
  if (kind === 'item' && product.when !== 'none') {
    const { off } = await workFor(payload)
    const date = text('date')
    const open = openDays(product, off, today, handover as 'collect' | 'deliver')
    if (!open.includes(date)) throw new ShopError('Please choose a day.')
    due = {
      dueDate: `${date}T12:00:00.000Z`,
      ...(product.hours && { hours: round(product.hours * quantity) }),
    }
  }

  const priced = gift ? { ...product, price: gift.value, deposit: null } : product
  const sum = priceOf(priced, chosen, quantity, false)
  const name = gift ? `${product.name} €${gift.value}` : product.name
  return {
    product,
    quantity,
    gift,
    // Nothing is asked for this until they are there.
    onTheDay: way === 'place',
    // Worked out for everything together.
    delivery: handover === 'deliver' ? product.delivery! : null,
    order: {
      title: `${quantity > 1 && kind !== 'class' ? `${quantity} × ` : ''}${name}`,
      type: idOf(product.type) ?? null,
      ...due,
      ...(kind === 'class' && { quantity }),
      handover,
      chosen: lines.join('\n') || undefined,
      price: sum.price,
      extras: sum.extras,
      deposit: way === 'place' ? 0 : sum.deposit,
      // There is nothing left to do for these.
      progress:
        kind === 'download' || kind === 'gift' ? ('finished' as const) : ('agreed' as const),
    },
  }
}

export type Read = Awaited<ReturnType<typeof read>>
export type OrderToMake = Read['order'] & { address?: string }

const full = (still: number) =>
  still > 0
    ? `Only ${still} ${still === 1 ? 'place is' : 'places are'} left.`
    : 'Sorry, that date is full. Someone may be paying for the last place: try again in half an hour.'
const noTime = (still: number) =>
  still > 0
    ? `There is only time to make ${still} more that week. Please choose fewer, or another day.`
    : 'Sorry, that week is fully booked. Please choose another day.'

type Wanted = Asking & { wanted?: number }

/** How much a line takes: hours of its week, or places at a class. Nothing if it has no limit. */
const takes = ({ product, quantity, order }: Read) =>
  product.sells === 'class'
    ? { of: `${product.id} ${order.session}`, amount: quantity }
    : order.dueDate && order.hours
      ? { of: weekOf(day(order.dueDate)!), amount: order.hours }
      : null

/** Why there is not enough of something, if there is not. */
export async function shortage(payload: Payload, line: Read, { wanted, ...asking }: Wanted = {}) {
  const taken = takes(line)
  if (!taken) return undefined
  const { product, order } = line
  // Lisa makes these whatever the week is like. They still count for the rest of the basket.
  if (product.sells !== 'class' && product.taking === 'always') return undefined
  const course = product.sells === 'class'
  const still = course
    ? await left(payload, product, order.session, asking)
    : freeIn(await workFor(payload, asking), day(order.dueDate)!)
  if (still === null) return undefined
  // Counting itself, or not yet.
  const free = asking.upTo ? round(still + taken.amount) : still
  if (free >= (wanted ?? taken.amount)) return undefined
  if (course) return full(free)
  // What is before it in the basket is taken as well.
  const rest = round(free - ((wanted ?? taken.amount) - taken.amount))
  return noTime(mostFor(product.hours, rest)!)
}

/** Looks at one line after another, where each takes from what the next can have. */
export function counting(payload: Payload, basket: string) {
  const all = new Map<string, number>()
  return async (line: Read) => {
    const taken = takes(line)
    if (!taken) return undefined
    const wanted = round((all.get(taken.of) ?? 0) + taken.amount)
    const short = await shortage(payload, line, { mine: basket, wanted })
    if (!short) all.set(taken.of, wanted)
    return short
  }
}

const itemsOf = async (payload: Payload, basket: string, req?: Req) =>
  isToken(basket)
    ? (
        await payload.find({
          collection: 'basket-items',
          where: { basket: { equals: basket } },
          sort: 'id',
          depth: 1,
          pagination: false,
          req,
        })
      ).docs
    : []

export const countItems = async (payload: Payload, basket?: string) =>
  isToken(basket)
    ? (await payload.count({ collection: 'basket-items', where: { basket: { equals: basket } } }))
        .totalDocs
    : 0

/** Puts one thing in a basket, as it was filled in on its page. */
export async function addToBasket(payload: Payload, basket: string, form: FormData) {
  const answers: Answers = {}
  for (const [name, value] of form) {
    if (/^(quantity|amount|to|from|message|handover|session|date|choice-\w+)$/.test(name)) {
      if (typeof value === 'string' && value) answers[name] = value.slice(0, 4000)
    }
  }
  const id = Number(form.get('product'))
  const product = Number.isInteger(id)
    ? await payload.findByID({ collection: 'products', id, depth: 0, disableErrors: true })
    : null
  const sent = (product?.choices ?? []).flatMap((choice) => {
    if (choice.type !== 'picture') return []
    delete answers[`choice-${choice.id}`]
    const file = form.get(`choice-${choice.id}`)
    return file instanceof File && file.size ? [{ file, choice }] : []
  })
  for (const { choice } of sent) answers[`choice-${choice.id}`] = 'yes'

  const line = await read(payload, product, answers)
  const short = await shortage(payload, line, { mine: basket })
  if (short) throw new ShopError(short)
  if ((await countItems(payload, basket)) >= mostInOne) {
    throw new ShopError('Your basket is full. Please pay for what is in it first.')
  }
  if ((await payload.count({ collection: 'basket-items' })).totalDocs >= mostKept) {
    await sweepBaskets(payload)
    throw new ShopError('The shop is very busy. Please try again in a few minutes.')
  }

  const files = await Promise.all(sent.map(({ file, choice }) => picture(file, choice.label!)))
  const pictures: number[] = []
  for (const file of files) {
    pictures.push((await payload.create({ collection: 'private-files', data: {}, file })).id)
  }
  await payload.create({
    collection: 'basket-items',
    data: { basket, product: line.product.id, answers, pictures },
  })
}

/** Takes things out of baskets, with their pictures unless someone is paying for them. */
async function drop(payload: Payload, items: BasketItem[]) {
  for (const { id, pictures } of items) {
    const ids = (pictures ?? []).map((item) => (typeof item === 'object' ? item.id : item))
    const paying = await payload.count({ collection: 'checkouts', where: { item: { equals: id } } })
    if (ids.length && !paying.totalDocs) {
      await payload.delete({ collection: 'private-files', where: { id: { in: ids } } })
    }
    await payload.delete({ collection: 'basket-items', id })
  }
}

export async function removeItem(payload: Payload, basket: string, id: number) {
  await drop(
    payload,
    (await itemsOf(payload, basket)).filter((item) => item.id === id),
  )
}

/** Baskets that were left behind. */
export async function sweepBaskets(payload: Payload) {
  const before = new Date(Date.now() - daysKept * 86_400_000).toISOString()
  const { docs } = await payload.find({
    collection: 'basket-items',
    where: { createdAt: { less_than: before } },
    depth: 0,
    pagination: false,
  })
  await drop(payload, docs)
}

export type Priced = {
  item: number
  line: Read
  pictures: number[]
  extras: Extra[]
  /** In cents. */
  total: number
  card: number
  gifts: GiftPart[]
}

/** The least that Stripe takes. */
const least = 50

/** What everything in a basket comes to, with the codes that were typed. All in cents. */
export async function quote(payload: Payload, basket: string, codes: string[] = [], req?: Req) {
  const items = await itemsOf(payload, basket, req)
  const lines: Priced[] = []
  const lacks = counting(payload, basket)
  const problems: { item: number; name: string; words: string }[] = []
  for (const item of items) {
    const product = typeof item.product === 'object' ? item.product : null
    try {
      const line = await read(payload, product ?? null, item.answers as Answers)
      const short = await lacks(line)
      if (short) throw new ShopError(short)
      const pictures = (item.pictures ?? []).map((file) =>
        typeof file === 'object' ? file.id : file,
      )
      const extras = [...line.order.extras]
      lines.push({ item: item.id, line, pictures, extras, total: 0, card: 0, gifts: [] })
    } catch (error) {
      if (!(error instanceof ShopError)) throw error
      problems.push({ item: item.id, name: product?.name ?? 'Something', words: error.message })
    }
  }

  const codeProblems: string[] = []
  const cards: { id: number; code: string; left: number }[] = []
  let discount: { code: string; percent: number; left: number } | undefined
  for (const typed of [...new Set(codes)].slice(0, 10)) {
    const found = await readCode(payload, typed, basket, req)
    if (typeof found === 'string') codeProblems.push(found)
    else if (found.kind === 'gift') {
      const { id, code } = found.card
      if (!cards.some((card) => card.id === id)) cards.push({ id, code: code!, left: found.left })
    } else if (discount) codeProblems.push('Only one discount code can be used at a time.')
    else {
      const { code, kind, off } = found.discount
      discount =
        kind === 'percent'
          ? { code, percent: off, left: 0 }
          : { code, percent: 0, left: cents(off) }
    }
  }

  // Money off comes before delivery, and a gift card is worth what it costs.
  let saved = 0
  for (const priced of lines) {
    const { line, extras } = priced
    const before = cents(line.order.price) + extras.reduce((sum, e) => sum + cents(e.price), 0)
    priced.total = before
    if (!discount || line.gift) continue
    const off = Math.min(
      before,
      discount.percent ? Math.round((before * discount.percent) / 100) : discount.left,
    )
    if (!off) continue
    if (!discount.percent) discount.left -= off
    extras.push({ label: `Discount ${discount.code}`, price: -off / 100 })
    priced.total -= off
    saved += off
  }

  // What goes out on the same day goes out together, for the dearest of its prices.
  let delivery = 0
  const days = byKey(
    lines.filter(({ line }) => line.delivery !== null),
    ({ line }) => day(line.order.dueDate) ?? '',
  )
  for (const together of days.values()) {
    const dearest = together.reduce((a, b) => (b.line.delivery! > a.line.delivery! ? b : a))
    const price = dearest.line.delivery!
    if (!price) continue
    dearest.extras.push({ label: 'Delivery', price })
    dearest.total += cents(price)
    delivery += cents(price)
  }

  for (const priced of lines) {
    const deposit = Math.min(cents(priced.line.order.deposit), priced.total)
    priced.card = priced.line.onTheDay ? 0 : deposit || priced.total
  }
  const now = lines.reduce((sum, { card }) => sum + card, 0)

  // A gift card pays for anything but another gift card.
  const payable = lines.filter(({ line }) => !line.gift).reduce((sum, { card }) => sum + card, 0)
  let byGift = Math.min(
    payable,
    cards.reduce((sum, { left }) => sum + left, 0),
  )
  const rest = now - byGift
  // Leaves enough for Stripe to take, when it is not all covered.
  if (byGift && rest > 0 && rest < least) byGift = Math.max(0, now - least)
  const gifts = new Map<string, number>()
  let toGive = byGift
  for (const card of cards) {
    for (const priced of lines) {
      if (priced.line.gift) continue
      const amount = Math.min(card.left, priced.card, toGive)
      if (!amount) continue
      card.left -= amount
      priced.card -= amount
      toGive -= amount
      priced.gifts.push({ card: card.id, amount })
      gifts.set(card.code, (gifts.get(card.code) ?? 0) + amount)
    }
  }

  const total = lines.reduce((sum, priced) => sum + priced.total, 0)
  return {
    lines,
    problems,
    codeProblems,
    discount: discount && { code: discount.code, amount: saved },
    gifts: [...gifts].map(([code, amount]) => ({ code, amount })),
    delivery,
    total,
    later: total - now,
    card: now - byGift,
  }
}

export type Quote = Awaited<ReturnType<typeof quote>>

/** What the basket page shows. Only what its owner may see. */
export async function showBasket(payload: Payload, basket: string, codes: string[] = []) {
  const { lines, ...rest } = await quote(payload, basket, codes)
  return {
    ...rest,
    lines: lines.map(({ item, line, pictures }) => ({
      item,
      title: line.order.title,
      href: addressOf(line.product),
      chosen: line.order.chosen,
      pictures: pictures.length,
      people: line.order.session ? line.quantity : undefined,
      handover: line.order.handover,
      day: day(line.order.dueDate),
      time: line.order.dueTime,
      // Delivery and money off are shown for everything together.
      price:
        cents(line.order.price) +
        line.order.extras.reduce((sum, { price }) => sum + cents(price), 0),
      deposit: cents(line.order.deposit),
      onTheDay: line.onTheDay && cents(line.order.price) > 0,
    })),
    delivers: lines.some(({ line }) => line.order.handover === 'deliver'),
    // For a download or a gift card there is nothing to phone about.
    phone: lines.some(({ line }) => !['download', 'gift'].includes(line.product.sells ?? 'item')),
  }
}

export type Shown = Awaited<ReturnType<typeof showBasket>>
