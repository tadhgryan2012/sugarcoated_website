import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

import { addDays, day, type Line, todayInIreland } from '@/lib/orders'
import { classDays } from '@/lib/places'
import { typeOf } from '@/lib/productTypes'
import { idOf } from '@/lib/tags'
import { workFor } from '@/lib/work'

import { Calendar } from './Calendar'
import { customerOf, linesFor, OrderButtons, OrderLine } from './lines'

// A place at a class that is paid for and has been needs nothing more.
const been = ({ order, sums }: Line) =>
  Boolean(order.session) &&
  !sums.owed &&
  !sums.depositLeft &&
  (day(order.dueDate) ?? '') < todayInIreland()
const open = (line: Line) =>
  line.order.progress !== 'finished' && line.order.progress !== 'cancelled' && !been(line)
const filters: Record<string, { label: string; keep: (line: Line) => boolean }> = {
  open: { label: 'To do', keep: open },
  owed: { label: 'Money owed', keep: ({ sums }) => sums.owed > 0 || sums.depositLeft > 0 },
  deposit: { label: 'Deposit not paid', keep: ({ sums }) => sums.state === 'deposit' },
  paid: { label: 'Paid', keep: ({ sums }) => sums.state === 'paid' },
  finished: { label: 'Finished', keep: ({ order }) => order.progress === 'finished' },
  all: { label: 'All', keep: () => true },
}

type Props = { payload: Payload; searchParams?: Record<string, string | string[] | undefined> }

/** Every order, as a list to search or a month to look at. */
export async function OrderList({ payload, searchParams = {} }: Props) {
  const today = todayInIreland()
  const one = (name: string) => String(searchParams[name] ?? '')
  const type = await typeOf(payload, Number(one('type')) || null)
  const lines = await linesFor(payload, type ? { type: { equals: type.id } } : {})
  const also = type ? `&type=${type.id}` : ''

  if (one('show') === 'calendar') {
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one('month')) ? one('month') : today.slice(0, 7)
    const classes = (await classDays(payload, addDays(`${month}-01`, -7))).filter(
      ({ product }) => !type || idOf(product.type) === type.id,
    )
    const work = await workFor(payload, { from: `${month}-01` })
    return <Calendar {...{ lines, classes, month, today, work, type }} />
  }

  const chosen = Object.hasOwn(filters, one('only')) ? one('only') : 'open'
  const search = one('find').trim().toLowerCase()
  const text = ({ order }: Line) => {
    const customer = customerOf(order)
    return [
      order.title,
      customer?.name,
      customer?.email,
      customer?.phone,
      order.details,
      order.chosen,
    ]
      .join(' ')
      .toLowerCase()
  }
  const newestFirst = chosen === 'finished' || chosen === 'all'
  const shown = lines
    // A search looks everywhere, or a finished order would seem not to exist.
    .filter((line) => (search ? text(line).includes(search) : filters[chosen].keep(line)))
    .sort((a, b) => {
      const [x, y] = [a, b].map(({ order }) => day(order.dueDate) ?? '9999')
      return newestFirst ? y.localeCompare(x) : x.localeCompare(y)
    })

  return (
    <div className="orders-page gutter--left gutter--right">
      <header>
        <h1>{type ? `Orders: ${type.name}` : 'Orders'}</h1>
        <OrderButtons at="list" type={type?.id} />
      </header>
      <form className="order-search">
        {type && <input type="hidden" name="type" value={type.id} />}
        <input
          type="search"
          name="find"
          aria-label="Find an order"
          placeholder="Find by name, email, phone or what it is"
          defaultValue={one('find')}
        />
        <button className="btn btn--style-secondary btn--size-small">Find</button>
      </form>
      <nav className="order-filters" aria-label="Which orders">
        {Object.entries(filters).map(([key, { label }]) => (
          <Link
            key={key}
            href={`/admin/collections/orders?only=${key}${also}`}
            aria-current={!search && key === chosen ? 'page' : undefined}
            prefetch={false}
          >
            {label}
          </Link>
        ))}
      </nav>
      {shown.length ? (
        <section className="order-group">
          <ul>
            {shown.map((line) => (
              <OrderLine key={line.order.id} line={line} today={today} />
            ))}
          </ul>
        </section>
      ) : (
        <p>{search ? 'No order matches.' : 'No orders here.'}</p>
      )}
    </div>
  )
}
