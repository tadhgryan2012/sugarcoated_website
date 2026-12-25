'use client'

import { FieldLabel, useField, useFormFields } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

import { addDays, showDay, todayInIreland } from '@/lib/orders'
import { daysOf, inHours, isOff, type Plan, weekOf, type Work } from '@/lib/weeks'

import './orders.css'

const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const monthOf = (month: string, by: number) => {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

/** Press a day to have it off, or type other hours for a week. Kept once the screen is saved. */
export function WorkCalendar({ path }: { path: string }) {
  const { value, setValue, showError, errorMessage } = useField<Plan | null>({ path })
  const usual = useFormFields(([fields]) => fields.hours?.value) as number | null | undefined
  const today = todayInIreland()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [known, setKnown] = useState<Work & { due: Record<string, number> }>()

  useEffect(() => {
    fetch('/api/globals/working-hours/weeks')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setKnown)
      // The days can still be chosen without it.
      .catch(() => undefined)
  }, [])

  const off = value?.off ?? []
  const weeks = value?.weeks ?? {}
  // What has passed is of no use to anyone.
  const keep = (next: Plan) =>
    setValue({
      off: [...new Set(next.off ?? off)].filter((date) => date >= weekOf(today)).sort(),
      weeks: Object.fromEntries(
        Object.entries(next.weeks ?? weeks).filter(([monday]) => monday >= weekOf(today)),
      ),
    })
  const without = (days: string[]) => off.filter((date) => !days.includes(date))

  const mondays: string[] = []
  for (let monday = weekOf(`${month}-01`); monday.slice(0, 7) <= month;) {
    // A week that is over needs nothing.
    if (monday >= weekOf(today)) mondays.push(monday)
    monday = addDays(monday, 7)
  }

  return (
    <div className="field-type work-plan">
      <FieldLabel label="Days off, and other weeks" path={path} />
      <p>
        Press a day to have it off: nobody can choose it for collection or delivery. Type hours
        beside a week that is busier or quieter than usual. Then press Save.
      </p>
      <div className="work-plan-top">
        <button
          type="button"
          className="btn btn--style-secondary btn--size-small"
          disabled={month <= today.slice(0, 7)}
          onClick={() => setMonth(monthOf(month, -1))}
        >
          Earlier
        </button>
        <strong aria-live="polite">
          {showDay(`${month}-01`, {
            weekday: undefined,
            day: undefined,
            month: 'long',
            year: 'numeric',
          })}
        </strong>
        <button
          type="button"
          className="btn btn--style-secondary btn--size-small"
          onClick={() => setMonth(monthOf(month, 1))}
        >
          Later
        </button>
      </div>
      <div className="work-week work-week--names" aria-hidden="true">
        {names.map((name) => (
          <span key={name}>{name}</span>
        ))}
        <span>Hours that week</span>
      </div>
      {mondays.map((monday) => {
        const days = daysOf(monday)
        const away = isOff({ off }, monday)
        const booked = known?.booked[monday] ?? 0
        const hours = away ? 0 : (weeks[monday] ?? usual ?? null)
        const from = `the week of ${showDay(monday, { weekday: undefined, month: 'long' })}`
        return (
          <div key={monday} className="work-week">
            {days.map((date) => {
              const due = known?.due[date]
              const isOffDay = off.includes(date)
              return (
                <button
                  key={date}
                  type="button"
                  className={date.startsWith(month) ? undefined : 'outside'}
                  aria-pressed={isOffDay}
                  aria-label={`${showDay(date, { weekday: 'long', month: 'long' })}${isOffDay ? ', off' : ''}${due ? `, ${due} due` : ''}`}
                  disabled={date < today}
                  onClick={() => keep({ off: isOffDay ? without([date]) : [...off, date] })}
                >
                  {Number(date.slice(8))}
                  <small>{isOffDay ? 'Off' : due ? `${due} due` : ''}</small>
                  {isOffDay && Boolean(due) && <small className="work-over">{due} due</small>}
                </button>
              )
            })}
            <div className="work-week-hours">
              <input
                type="number"
                min={0}
                max={168}
                step="any"
                aria-label={`Hours for ${from}`}
                disabled={away}
                placeholder={away ? '0' : usual || usual === 0 ? String(usual) : 'No limit'}
                value={away ? '' : (weeks[monday] ?? '')}
                onChange={({ target }) => {
                  const { [monday]: _, ...others } = weeks
                  const typed = target.value === '' ? {} : { [monday]: Number(target.value) }
                  keep({ weeks: { ...others, ...typed } })
                }}
              />
              <button
                type="button"
                className="work-week-all"
                aria-label={`${away ? 'Work' : 'Take off'} ${from}`}
                onClick={() => keep({ off: away ? without(days) : [...off, ...days] })}
              >
                {away ? 'Work this week' : 'Week off'}
              </button>
              <small className={hours !== null && booked > hours ? 'work-over' : undefined}>
                {booked ? `${inHours(booked)} booked` : ''}
              </small>
            </div>
          </div>
        )
      })}
      {showError && <p role="alert">{errorMessage}</p>}
    </div>
  )
}
