'use client'

import { useRowLabel } from '@payloadcms/ui'
import React from 'react'

import { euro, showDay } from '@/lib/orders'

type Row = {
  label?: string
  heading?: string
  price?: number
  date?: string
  time?: string
  places?: number
}

/** Names a closed row by what is in it. */
export function RowLabel() {
  const { data, rowNumber } = useRowLabel<Row>()
  const { label, heading, price, date, time, places } = data ?? {}
  const words = [
    label ?? heading,
    date && showDay(date.slice(0, 10), { year: 'numeric' }),
    time,
    typeof places === 'number' && `${places} places`,
    price && `+${euro(price)}`,
  ].filter(Boolean)
  return <span>{words.join(', ') || `Number ${(rowNumber ?? 0) + 1}`}</span>
}
