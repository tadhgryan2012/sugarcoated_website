import Link from 'next/link'
import type { Payload, Where } from 'payload'
import React from 'react'

import { balanceDay, byKey, day, euro, type Line, showDay, sums } from '@/lib/orders'
import type { Customer, Order, Payment } from '@/payload-types'

import './orders.css'

/** Orders with what is paid and owed on each. */
export async function linesFor(payload: Payload, where: Where = {}): Promise<Line[]> {
  const { docs } = await payload.find({ collection: 'orders', where, depth: 1, pagination: false })
  if (!docs.length) return []
  const paid = await payload.find({
    collection: 'payments',
    where: { order: { in: docs.map(({ id }) => id) } },
    depth: 0,
    pagination: false,
  })
  const byOrder = byKey(paid.docs as Payment[], (payment) => payment.order as number)
  return docs.map((order) => ({ order, sums: sums(order, byOrder.get(order.id) ?? []) }))
}

export const customerOf = (order: Order) =>
  order.customer && typeof order.customer === 'object' ? (order.customer as Customer) : null

/** What there is to say about the money, in a few words. */
export function moneyWords({ sums, order }: Line, today: string) {
  switch (sums.state) {
    case 'cancelled':
      return { words: 'Cancelled', tone: 'grey' }
    case 'deposit':
      return { words: `${euro(sums.depositLeft)} deposit not paid`, tone: 'red' }
    case 'unpriced':
      return { words: 'No price yet', tone: 'amber' }
    case 'over':
      return { words: `${euro(sums.over)} too much paid`, tone: 'red' }
    case 'paid':
      return { words: 'Paid', tone: 'green' }
    case 'owed': {
      const by = balanceDay(order)
      const late = by && by < today
      return {
        words: `${euro(sums.owed)} owed${late ? ', late' : ''}`,
        tone: late ? 'red' : 'amber',
      }
    }
  }
}

const handovers = { collect: 'Collect', deliver: 'Deliver', attend: 'Here', choose: 'Not chosen' }

export function OrderLine({ line, today }: { line: Line; today: string }) {
  const { order } = line
  const { words, tone } = moneyWords(line, today)
  const due = day(order.dueDate)
  return (
    <li>
      <Link className="order-line" href={`/admin/collections/orders/${order.id}`} prefetch={false}>
        <span className="order-line-day">{due ? showDay(due) : 'No date'}</span>
        <span className="order-line-what">
          <strong>{customerOf(order)?.name ?? 'No customer'}</strong> {order.title}
        </span>
        <span className="order-line-how">
          {handovers[order.handover ?? 'collect']} {order.dueTime}
        </span>
        <span className={`order-money order-money--${tone}`}>{words}</span>
      </Link>
    </li>
  )
}

export function OrderLines({
  title,
  lines,
  today,
}: {
  title: string
  lines: Line[]
  today: string
}) {
  if (!lines.length) return null
  return (
    <section className="order-group">
      <h3>
        {title} <span>{lines.length}</span>
      </h3>
      <ul>
        {lines.map((line) => (
          <OrderLine key={line.order.id} line={line} today={today} />
        ))}
      </ul>
    </section>
  )
}

export function OrderButtons({ at, type }: { at?: 'list' | 'calendar'; type?: number }) {
  const only = (path: string) =>
    `${path}${type ? `${path.includes('?') ? '&' : '?'}type=${type}` : ''}`
  const button = 'btn btn--size-small btn--style-'
  return (
    <nav className="order-buttons">
      <Link
        className={`${button}primary`}
        href={only('/admin/collections/orders/create')}
        prefetch={false}
      >
        New order
      </Link>
      {at !== 'list' && (
        <Link
          className={`${button}secondary`}
          href={only('/admin/collections/orders')}
          prefetch={false}
        >
          {type ? 'List' : 'All orders'}
        </Link>
      )}
      {at !== 'calendar' && (
        <Link
          className={`${button}secondary`}
          href={only('/admin/collections/orders?show=calendar')}
          prefetch={false}
        >
          Calendar
        </Link>
      )}
    </nav>
  )
}
