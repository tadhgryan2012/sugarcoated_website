'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'

import { euro, showDay } from '@/lib/orders'
import type { Product } from '@/payload-types'

import { placesWords } from './classes'
import './orders.css'

type Booking = {
  id: number
  session: string
  date: string
  quantity: number
  name: string
  phone?: string
  email?: string
  chosen?: string
  owed: number
}

function Add({ product, session }: { product: number; session: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [message, setMessage] = useState('')
  const small = 'btn btn--size-small btn--style-secondary'
  if (!open) {
    return (
      <button type="button" className={small} onClick={() => setOpen(true)}>
        Add someone by hand
      </button>
    )
  }
  const add = async () => {
    setMessage('')
    const response = await fetch(`/api/products/${product}/bookings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ session, name, quantity }),
    }).catch(() => null)
    const answer = await response?.json().catch(() => null)
    if (response?.ok) window.location.href = `/admin/collections/orders/${answer.id}`
    else setMessage(answer?.error ?? 'That did not work. Please try again.')
  }
  return (
    <div className="order-record">
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        How many people
        <input
          type="number"
          min={1}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </label>
      <button type="button" className={small} onClick={add}>
        Add the booking
      </button>
      <p role="alert">{message}</p>
    </div>
  )
}

/** On a class: who is coming on each date. */
export function Bookings() {
  const { id, savedDocumentData, lastUpdateTime } = useDocumentInfo()
  const [bookings, setBookings] = useState<Booking[]>()
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    if (!id) return
    return fetch(`/api/products/${id}/bookings`)
      .then((response) => response.json())
      .then((answer) => setBookings(answer.bookings))
      .catch(() => setFailed(true))
  }, [id])
  useEffect(() => void load(), [load, lastUpdateTime])

  if (!id) return null
  if (failed) return <p className="order-box">The bookings could not be loaded. Reload the page.</p>
  if (!bookings) return <p className="order-box">Loading who is coming…</p>

  const dates = [...((savedDocumentData as Product | undefined)?.sessions ?? [])]
    .filter((session) => session.date)
    .sort((a, b) => b.date.localeCompare(a.date))
  const known = new Set(dates.map((session) => session.id))
  const lost = bookings.filter((booking) => !known.has(booking.session))
  const list = (found: Booking[]) => (
    <ul className="order-payments">
      {found.map((booking) => (
        <li key={booking.id}>
          <Link href={`/admin/collections/orders/${booking.id}`} prefetch={false}>
            {booking.name}
          </Link>
          <span>{booking.quantity === 1 ? '1 person' : `${booking.quantity} people`}</span>
          <span>{[booking.phone, booking.email].filter(Boolean).join(', ')}</span>
          {booking.chosen && <span className="booking-chosen">{booking.chosen}</span>}
          <span>{booking.owed ? `${euro(booking.owed)} owed` : 'Paid'}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <section className="order-box" aria-label="Who is coming">
      <h3>Who is coming</h3>
      {!dates.length && !lost.length && <p>Add the dates below and save, to take bookings.</p>}
      {dates.map((session) => {
        const found = bookings.filter((booking) => booking.session === session.id)
        const taken = found.reduce((sum, booking) => sum + booking.quantity, 0)
        return (
          <div key={session.id} className="booking-date">
            <h4>
              {showDay(session.date.slice(0, 10), { year: 'numeric' })}
              {session.time && `, ${session.time}`}{' '}
              <span>
                {placesWords({
                  taken,
                  places: session.places,
                  product: savedDocumentData as Product,
                })}
              </span>
            </h4>
            {list(found)}
            <Add product={Number(id)} session={session.id!} />
          </div>
        )
      })}
      {lost.length > 0 && (
        <div className="booking-date">
          <h4>On a date that was removed</h4>
          {list(lost)}
        </div>
      )}
    </section>
  )
}
