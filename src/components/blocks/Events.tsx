'use client'

import React, { useEffect, useState } from 'react'

import type { ComingEvent } from '@/lib/events'
import { showDay } from '@/lib/orders'
import type { EventsBlock } from '@/payload-types'

/** The classes and events coming up. It keeps itself up to date from their dates. */
export function Events({ most, events: given }: EventsBlock & { events?: ComingEvent[] }) {
  const [found, setFound] = useState<ComingEvent[]>()
  // The page brings them along. The page editor does not, so there they are asked for.
  useEffect(() => {
    if (given) return
    fetch('/api/events')
      .then((response) => response.json())
      .then(setFound)
      .catch(() => setFound([]))
  }, [given])

  const events = given ?? found
  if (!events) return <p className="block-events-none">Loading what is coming up…</p>
  if (!events.length) {
    return (
      <p className="block-events-none">
        There are no dates at the moment. New ones will show here.
      </p>
    )
  }
  const limit = Number(most)
  return (
    <ul className="block-events">
      {(limit ? events.slice(0, limit) : events).map((event) => {
        const [weekday, number, month] = ['weekday', 'day', 'month'].map((part) =>
          new Intl.DateTimeFormat('en-IE', {
            [part]: part === 'day' ? 'numeric' : 'short',
            timeZone: 'UTC',
          }).format(new Date(`${event.date}T12:00:00Z`)),
        )
        const when = [showDay(event.date, { weekday: 'long', month: 'long' }), event.time]
        return (
          <li key={event.id}>
            <time dateTime={event.date} aria-hidden="true">
              <span>{weekday}</span>
              <strong>{number}</strong>
              <span>{month}</span>
            </time>
            {event.picture && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={event.picture.url} alt="" loading="lazy" />
            )}
            <div className="block-events-what">
              <h3>
                <a href={event.href}>{event.name}</a>
              </h3>
              <p>{[...when, event.place].filter(Boolean).join(' · ')}</p>
              {event.text && <p className="block-events-text">{event.text}</p>}
            </div>
            <div className="block-events-book">
              {event.price && <strong>{event.price}</strong>}
              {event.room && <span>{event.room}</span>}
              <a
                className="shop-button"
                href={event.href}
                aria-label={`${event.button}: ${event.name}, ${when[0]}`}
              >
                {event.button}
              </a>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
