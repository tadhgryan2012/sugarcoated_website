import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

import { addDays, euro, groups, showDay, todayInIreland } from '@/lib/orders'
import { classDays } from '@/lib/places'
import { workFor } from '@/lib/work'

import { ClassLines } from './classes'
import { WeekLine } from './WeekLine'
import { linesFor, OrderButtons, OrderLines } from './lines'

/** The first thing in the admin: what needs doing, and what is owed. */
export async function Today({ payload }: { payload: Payload }) {
  const today = todayInIreland()
  const [lines, enquiries, classes, work] = await Promise.all([
    linesFor(payload, { progress: { not_equals: 'cancelled' } }),
    payload.find({
      collection: 'form-entries',
      where: { status: { equals: 'new' } },
      sort: '-createdAt',
      limit: 6,
      depth: 0,
    }),
    classDays(payload, today),
    workFor(payload),
  ])
  const month = classes.filter(({ date }) => date <= addDays(today, 30))
  const found = groups(lines, today)
  const owed = lines.reduce((total, line) => total + Math.round(line.sums.owed * 100), 0) / 100
  const nothing =
    !month.length && !enquiries.totalDocs && Object.values(found).every((group) => !group.length)

  return (
    <div className="orders-today">
      <header>
        <div>
          <h2>{showDay(today, { weekday: 'long', month: 'long' })}</h2>
          <p>
            Owed to you: <strong>{euro(owed)}</strong>
          </p>
          <p className="orders-weeks">
            This week <WeekLine work={work} date={today} /> Next week{' '}
            <WeekLine work={work} date={addDays(today, 7)} />
          </p>
        </div>
        <OrderButtons />
      </header>

      {enquiries.totalDocs > 0 && (
        <section className="order-group">
          <h3>
            New enquiries <span>{enquiries.totalDocs}</span>
          </h3>
          <ul>
            {enquiries.docs.map((entry) => (
              <li key={entry.id}>
                <Link
                  className="order-line"
                  href={`/admin/collections/form-entries/${entry.id}`}
                  prefetch={false}
                >
                  <span className="order-line-day">{showDay(entry.createdAt.slice(0, 10))}</span>
                  <span className="order-line-what">
                    <strong>{entry.summary}</strong> {entry.form}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {enquiries.totalDocs > enquiries.docs.length && (
            <Link href="/admin/collections/form-entries" prefetch={false}>
              See all enquiries
            </Link>
          )}
        </section>
      )}

      <OrderLines title="Late" lines={found.late} today={today} />
      <OrderLines title="Today" lines={found.today} today={today} />
      <OrderLines title="Next 7 days" lines={found.week} today={today} />
      <ClassLines classes={month} />
      <OrderLines title="Waiting for a deposit" lines={found.waiting} today={today} />
      <OrderLines title="Finished, but money is owed" lines={found.owing} today={today} />
      <OrderLines title="No date yet" lines={found.undated} today={today} />
      <OrderLines title="Later" lines={found.later} today={today} />
      {nothing && <p>Nothing is waiting. New enquiries and orders appear here.</p>}
    </div>
  )
}
