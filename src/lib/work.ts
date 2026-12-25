import type { Payload } from 'payload'

import type { Order } from '@/payload-types'

import { day, todayInIreland } from './orders'
import { type Plan, round, weekOf, type Work } from './weeks'

/** How long someone has to pay, during which nobody else can take their place. */
export const holdMinutes = 31

export type Asking = {
  /** The checkout asking, which counts itself and those before it. */
  upTo?: number
  /** The basket asking, which does not stand in its own way. */
  mine?: string
}

/** The hours of each week, and what is due in it: orders, classes and what is being paid for. */
export async function workFor(
  payload: Payload,
  { from = todayInIreland(), upTo, mine, except }: Asking & { from?: string; except?: number } = {},
): Promise<Work> {
  const start = weekOf(from)
  const since = `${start}T00:00:00.000Z`
  const all = { depth: 0, pagination: false } as const
  const [settings, orders, classes, paying] = await Promise.all([
    payload.findGlobal({ slug: 'working-hours' }),
    payload.find({
      collection: 'orders',
      where: {
        dueDate: { greater_than_equal: since },
        hours: { greater_than: 0 },
        progress: { not_equals: 'cancelled' },
        ...(except && { id: { not_equals: except } }),
      },
      select: { dueDate: true, hours: true },
      ...all,
    }),
    payload.find({
      collection: 'products',
      where: {
        sells: { equals: 'class' },
        hours: { greater_than: 0 },
        hidden: { not_equals: true },
      },
      select: { hours: true, sessions: true },
      ...all,
    }),
    payload.find({
      collection: 'checkouts',
      where: {
        made: { exists: false },
        createdAt: { greater_than: new Date(Date.now() - holdMinutes * 60_000).toISOString() },
        ...(mine && { basket: { not_equals: mine } }),
        ...(upTo && { id: { less_than_equal: upTo } }),
      },
      select: { order: true },
      ...all,
    }),
  ])
  const booked: Work['booked'] = {}
  const add = (date?: string | null, hours?: number | null) => {
    if (!date || !hours || day(date)! < start) return
    const week = weekOf(day(date)!)
    booked[week] = round((booked[week] ?? 0) + hours)
  }
  for (const { dueDate, hours } of orders.docs) add(dueDate, hours)
  // However many come, it takes the same time.
  for (const { sessions, hours } of classes.docs) {
    for (const { date } of sessions ?? []) add(date, hours)
  }
  for (const { order } of paying.docs) {
    const { dueDate, hours } = order as Pick<Order, 'dueDate' | 'hours'>
    add(dueDate, hours)
  }
  const plan = (settings.plan ?? {}) as Plan
  return { hours: settings.hours ?? null, off: plan.off ?? [], weeks: plan.weeks ?? {}, booked }
}
