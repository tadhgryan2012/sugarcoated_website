import Link from 'next/link'
import React from 'react'

import { addDays, byKey, day, type Line, showDay } from '@/lib/orders'

import type { ProductType } from '@/payload-types'
import type { ClassDay } from '@/lib/places'
import { weekOf, type Work } from '@/lib/weeks'

import { placesWords } from './classes'
import { WeekLine } from './WeekLine'
import { customerOf, moneyWords, OrderButtons } from './lines'

const move = (month: string, by: number) => {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

/** The month from the Monday it starts in to the Sunday it ends in. */
function weeks(month: string) {
  const first = `${month}-01`
  const weekday = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const start = addDays(first, -weekday)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  return days.slice(0, days[35].startsWith(month) ? 42 : days[28].startsWith(month) ? 35 : 28)
}

type Props = {
  lines: Line[]
  classes: ClassDay[]
  month: string
  today: string
  work: Work
  /** Only this type of product. */
  type?: ProductType | null
}

export function Calendar({ lines, classes, month, today, work, type }: Props) {
  // Everyone at a class is shown as the one class.
  const dates = new Set(classes.map(({ session }) => session))
  const kept = lines.filter(
    ({ order }) =>
      order.dueDate && order.progress !== 'cancelled' && !dates.has(order.session ?? ''),
  )
  const classesOn = byKey(classes, ({ date }) => date)
  const byDay = byKey(kept, ({ order }) => day(order.dueDate)!)
  const address = (to: string) =>
    `/admin/collections/orders?show=calendar&month=${to}${type ? `&type=${type.id}` : ''}`

  return (
    <div className="orders-page gutter--left gutter--right">
      <header>
        <h1>
          {showDay(`${month}-01`, {
            weekday: undefined,
            day: undefined,
            month: 'long',
            year: 'numeric',
          })}
          {type && `: ${type.name}`}
        </h1>
        <OrderButtons at="calendar" type={type?.id} />
      </header>
      <nav className="order-filters" aria-label="Month">
        <Link href={address(move(month, -1))}>Earlier</Link>
        <Link href={address(today.slice(0, 7))}>This month</Link>
        <Link href={address(move(month, 1))}>Later</Link>
      </nav>
      <ol className="order-calendar">
        {weeks(month).map((date) => {
          const due = byDay.get(date) ?? []
          const held = classesOn.get(date) ?? []
          const outside = !date.startsWith(month)
          const off = work.off.includes(date)
          const cell = (
            <li
              key={date}
              className={[
                off && 'off',
                outside && 'outside',
                date === today && 'today',
                !due.length && !held.length && 'empty',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <time dateTime={date}>
                <span className="order-calendar-weekday">
                  {showDay(date, { day: undefined, month: undefined })}{' '}
                </span>
                {Number(date.slice(8))}
              </time>
              {off && <span className="order-calendar-off"> Day off</span>}
              {held.map((item) => (
                <Link
                  key={item.session}
                  className="order-money order-money--blue"
                  href={`/admin/collections/products/${item.product.id}`}
                  prefetch={false}
                >
                  <strong>{item.product.name}</strong>
                  <small>
                    {item.time && `${item.time}, `}
                    {placesWords(item)}
                  </small>
                </Link>
              ))}
              {due.map((line) => {
                const { words, tone } = moneyWords(line, today)
                return (
                  <Link
                    key={line.order.id}
                    className={`order-money order-money--${tone}`}
                    href={`/admin/collections/orders/${line.order.id}`}
                    title={words}
                    prefetch={false}
                  >
                    <strong>{customerOf(line.order)?.name ?? 'No customer'}</strong>{' '}
                    {line.order.title}
                    <small>
                      {line.order.dueTime && `${line.order.dueTime}, `}
                      {words}
                    </small>
                  </Link>
                )
              })}
            </li>
          )
          // The hours of a week are for everything, whatever type is looked at.
          return date === weekOf(date) ? (
            <React.Fragment key={date}>
              <li className="order-calendar-week">
                Week of {showDay(date)} <WeekLine work={work} date={date} />
              </li>
              {cell}
            </React.Fragment>
          ) : (
            cell
          )
        })}
      </ol>
      {!kept.some(({ order }) => day(order.dueDate)!.startsWith(month)) &&
        !classes.some(({ date }) => date.startsWith(month)) && <p>Nothing is due this month.</p>}
    </div>
  )
}
