import type { Order, Payment } from '@/payload-types'

/** The kinds of order: their name, and the deposit asked when none is typed. */
export const orderKinds = {
  cake: { label: 'Celebration cake', deposit: 25 },
  wedding: { label: 'Wedding cake', deposit: 100 },
  party: { label: 'Party', deposit: 50 },
  class: { label: 'Class or workshop', deposit: 100 },
  product: { label: 'Shop item', deposit: 0 },
  other: { label: 'Something else', deposit: 0 },
}
export type OrderKind = keyof typeof orderKinds

type Priced = Pick<Order, 'kind' | 'price' | 'extras' | 'deposit' | 'settled' | 'progress'>
type Paid = Pick<Payment, 'amount'>

const cents = (euros?: number | null) => Math.round((euros ?? 0) * 100)

export type Sums = ReturnType<typeof sums>

/** What an order costs, and what has been paid. Always worked out from the payments themselves. */
export function sums(order: Priced, payments: Paid[]) {
  const priced = typeof order.price === 'number'
  const total = cents(order.price) + (order.extras ?? []).reduce((n, e) => n + cents(e.price), 0)
  const paid = payments.reduce((n, payment) => n + cents(payment.amount), 0)
  const closed = order.progress === 'cancelled' || Boolean(order.settled)

  const asked = cents(order.deposit ?? orderKinds[order.kind ?? 'other'].deposit)
  const deposit = priced ? Math.min(asked, total) : asked
  const depositLeft = closed ? 0 : Math.max(0, deposit - paid)
  const owed = closed || !priced ? 0 : Math.max(0, total - paid)
  const over = priced && !closed ? Math.max(0, paid - total) : 0

  const state =
    order.progress === 'cancelled'
      ? 'cancelled'
      : over
        ? 'over'
        : depositLeft
          ? 'deposit'
          : order.settled
            ? 'paid'
            : !priced
              ? 'unpriced'
              : owed
                ? 'owed'
                : 'paid'

  return {
    total: priced ? total / 100 : null,
    paid: paid / 100,
    owed: owed / 100,
    over: over / 100,
    deposit: deposit / 100,
    depositLeft: depositLeft / 100,
    state: state as 'cancelled' | 'over' | 'deposit' | 'unpriced' | 'owed' | 'paid',
  }
}

export const euro = (amount: number) =>
  `${amount < 0 ? '-' : ''}€${Math.abs(amount).toFixed(2).replace(/\.00$/, '')}`

/** Today's date in Ireland, wherever the server is. */
export const todayInIreland = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(now)

/** The day of a date typed in the admin, which is kept as noon on that day. */
export const day = (date?: string | null) => date?.slice(0, 10) ?? null

export const addDays = (from: string, days: number) => {
  const date = new Date(`${from}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const showDay = (date: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    ...options,
  })

/** When the rest has to be paid: two weeks before a wedding, otherwise the day it is due. */
export function balanceDay(order: Pick<Order, 'kind' | 'dueDate' | 'balanceDate'>) {
  if (order.balanceDate) return day(order.balanceDate)
  const due = day(order.dueDate)
  return due && order.kind === 'wedding' ? addDays(due, -14) : due
}

export function byKey<T, K>(items: T[], key: (item: T) => K) {
  const found = new Map<K, T[]>()
  for (const item of items) found.set(key(item), [...(found.get(key(item)) ?? []), item])
  return found
}

export type Line = { order: Order; sums: Sums }

/** Orders sorted into what needs doing when. Each is in one group. */
export function groups(lines: Line[], today: string) {
  const sorted = [...lines].sort((a, b) =>
    (day(a.order.dueDate) ?? '9999').localeCompare(day(b.order.dueDate) ?? '9999'),
  )
  const found = {
    late: [] as Line[],
    today: [] as Line[],
    week: [] as Line[],
    waiting: [] as Line[],
    later: [] as Line[],
    undated: [] as Line[],
    owing: [] as Line[],
  }
  const week = addDays(today, 7)
  for (const line of sorted) {
    const { progress, dueDate } = line.order
    const due = day(dueDate)
    if (progress === 'cancelled') continue
    // A place at a class that is paid for needs nothing: the class itself is shown.
    if (line.order.session && !line.sums.owed && !line.sums.depositLeft) continue
    if (progress === 'finished') {
      if (line.sums.owed || line.sums.depositLeft) found.owing.push(line)
    } else if (due && due < today) found.late.push(line)
    else if (due === today) found.today.push(line)
    else if (due && due <= week) found.week.push(line)
    else if (line.sums.state === 'deposit') found.waiting.push(line)
    else if (due) found.later.push(line)
    else found.undated.push(line)
  }
  return found
}
