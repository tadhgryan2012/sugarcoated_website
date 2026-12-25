'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

import { day, showDay } from '@/lib/orders'
import { hoursIn, round, weekOf, weekWords, type Work } from '@/lib/weeks'

import './orders.css'

/** Beside the hours of an order: how full its week is with it, before it is saved. */
export function OrderWeek() {
  const { id } = useDocumentInfo()
  const due = useFormFields(([fields]) => fields.dueDate?.value) as string | undefined
  const typed = useFormFields(([fields]) => fields.hours?.value) as number | undefined
  const progress = useFormFields(([fields]) => fields.progress?.value)
  const [work, setWork] = useState<Work>()
  const date = day(due)
  const monday = date && weekOf(date)

  useEffect(() => {
    if (!monday) return
    let current = true
    fetch(`/api/globals/working-hours/weeks?from=${monday}${id ? `&except=${id}` : ''}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((found) => current && setWork(found))
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [id, monday])

  if (progress === 'cancelled') return null
  const say = (words: string, tone = 'grey') => (
    <p className={`order-week-line order-money order-money--${tone}`} role="status">
      {words}
    </p>
  )
  if (!monday || !date) return say('Choose the day it is due to see how full that week is.')
  if (!work) return null
  const hours = typeof typed === 'number' ? typed : 0
  const full = { ...work, booked: { [monday]: round((work.booked[monday] ?? 0) + hours) } }
  const most = hoursIn(work, date)
  const over = most === null ? 0 : round(full.booked[monday] - most)
  const words = `Week of ${showDay(monday)}: ${weekWords(full, date)}${hours ? ' with this' : ''}.`
  const off = work.off.includes(date) ? ` ${showDay(date)} is a day off.` : ''
  if (over > 0) return say(`${words} That is ${over} too many.${off}`, 'red')
  if (!hours) return say(`${words} Type how long this takes, so that it counts.${off}`, 'amber')
  return say(words + off, off ? 'amber' : 'green')
}
