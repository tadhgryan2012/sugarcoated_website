'use client'

import React, { useState } from 'react'

import { addDays, showDay } from '@/lib/orders'

/** The days that can be chosen: a short list as buttons, a longer one as a calendar. */
export function DayPicker({
  days,
  value,
  onPick,
}: {
  days: string[]
  value: string
  onPick: (day: string) => void
}) {
  const months = [...new Set(days.map((day) => day.slice(0, 7)))]
  const [at, setAt] = useState(0)
  const month = months[Math.min(at, months.length - 1)]
  if (!month) return <p className="order-note">There is no day free at the moment.</p>

  const long = (day: string) => showDay(day, { weekday: 'long', month: 'long' })
  if (days.length <= 8) {
    return (
      <div className="day-list">
        {days.map((day) => (
          <button key={day} type="button" aria-pressed={day === value} onClick={() => onPick(day)}>
            {long(day)}
          </button>
        ))}
      </div>
    )
  }

  const first = `${month}-01`
  const blank = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const all = Array.from({ length: 31 }, (_, i) => addDays(first, i)).filter((day) =>
    day.startsWith(month),
  )
  return (
    <div className="day-picker">
      <div className="day-picker-top">
        <button
          type="button"
          aria-label="Earlier month"
          disabled={at === 0}
          onClick={() => setAt(at - 1)}
        >
          ‹
        </button>
        <strong aria-live="polite">
          {showDay(first, { weekday: undefined, day: undefined, month: 'long', year: 'numeric' })}
        </strong>
        <button
          type="button"
          aria-label="Later month"
          disabled={at >= months.length - 1}
          onClick={() => setAt(at + 1)}
        >
          ›
        </button>
      </div>
      <div className="day-picker-days">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => (
          <span key={name} aria-hidden="true">
            {name}
          </span>
        ))}
        {all.map((day, i) => (
          <button
            key={day}
            type="button"
            style={i ? undefined : { gridColumnStart: blank + 1 }}
            aria-label={long(day)}
            aria-pressed={day === value}
            disabled={!days.includes(day)}
            onClick={() => onPick(day)}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
      {value && <p className="order-note">Chosen: {long(value)}</p>}
    </div>
  )
}
