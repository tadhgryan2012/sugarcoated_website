import Link from 'next/link'
import React from 'react'

import { bookedIn, hoursIn, weekWords, type Work } from '@/lib/weeks'

/** How full a week is, and a way to change its hours. */
export function WeekLine({ work, date }: { work: Work; date: string }) {
  const [hours, booked] = [hoursIn(work, date), bookedIn(work, date)]
  const tone = hours === null || booked < hours ? 'blue' : booked > hours ? 'red' : 'amber'
  return (
    <Link
      className={`order-money order-money--${tone}`}
      href="/admin/globals/working-hours"
      prefetch={false}
    >
      {weekWords(work, date)}
    </Link>
  )
}
