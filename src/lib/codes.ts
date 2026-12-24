import { randomInt } from 'crypto'
import type { Payload } from 'payload'

import type { Discount, GiftCard, Order } from '@/payload-types'

import { addDays, day, todayInIreland } from './orders'
import type { Req } from './transaction'

/** A code as it is looked up: how it was typed does not matter. */
export const keyOf = (code: unknown) =>
  String(code ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')

// Without letters and numbers that look alike.
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export const newCode = () =>
  Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join(''),
  ).join('-')

/** Irish law asks for at least five years. */
export const giftExpiry = (from = todayInIreland()) => `${addDays(from, 5 * 366)}T12:00:00.000Z`

const cents = (euros?: number | null) => Math.round((euros ?? 0) * 100)

/** What is promised of a gift card to people who are paying at this moment. */
export type GiftPart = { card: number; amount: number }

/** What is left on a gift card, in cents, whether or not it can still be used. */
export async function leftOnCard(payload: Payload, card: GiftCard, req?: Req, mine?: string) {
  const [payments, waiting] = await Promise.all([
    payload.find({
      collection: 'payments',
      where: { giftCard: { equals: card.id } },
      depth: 0,
      pagination: false,
      req,
    }),
    payload.find({
      collection: 'checkouts',
      where: {
        made: { exists: false },
        gifts: { exists: true },
        ...(mine && { basket: { not_equals: mine } }),
      },
      depth: 0,
      pagination: false,
      req,
    }),
  ])
  const promised = waiting.docs
    .flatMap(({ gifts }) => (gifts as GiftPart[] | null) ?? [])
    .filter((part) => part.card === card.id)
  return (
    cents(card.value) -
    payments.docs.reduce((sum, { amount }) => sum + cents(amount), 0) -
    promised.reduce((sum, { amount }) => sum + amount, 0)
  )
}

const goneFor = (date?: string | null, today = todayInIreland()) =>
  Boolean(date) && day(date)! < today

export type Code =
  { kind: 'gift'; card: GiftCard; left: number } | { kind: 'discount'; discount: Discount }

/** What a code gives, or in words why it gives nothing. */
export async function readCode(
  payload: Payload,
  typed: string,
  mine?: string,
  req?: Req,
): Promise<Code | string> {
  const key = keyOf(typed)
  const unknown = `"${typed.slice(0, 40)}" is not a code we know. Please check it.`
  if (key.length < 3 || key.length > 40) return unknown
  const find = { where: { key: { equals: key } }, limit: 1, req } as const
  const [card] = (await payload.find({ collection: 'gift-cards', ...find, depth: 1 })).docs
  if (card) {
    const bought = card.order as Order | null | undefined
    if (card.stopped || bought?.progress === 'cancelled') return 'This gift card was stopped.'
    if (goneFor(card.expires)) return 'This gift card is out of date.'
    const left = await leftOnCard(payload, card, req, mine)
    return left > 0 ? { kind: 'gift', card, left } : 'There is nothing left on this gift card.'
  }
  const [discount] = (await payload.find({ collection: 'discounts', ...find, depth: 0 })).docs
  if (!discount || (discount.from && day(discount.from)! > todayInIreland())) return unknown
  if (goneFor(discount.until)) return 'This discount is over.'
  return { kind: 'discount', discount }
}
