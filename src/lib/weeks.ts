import type { Product } from '@/payload-types'

import { addDays } from './orders'

/** What is typed in the calendar of the settings. */
export type Plan = {
  /** Days off, such as 2027-01-05. */
  off?: string[]
  /** Hours for one week that differ from the usual, by the Monday it starts on. */
  weeks?: Record<string, number>
}

/** The hours there are to work, and those already taken, by the Monday of their week. */
export type Work = { hours: number | null; off: string[]; weeks: Record<string, number> } & {
  booked: Record<string, number>
}

/** Adding up quarters and tenths of hours must not make 5.999. */
export const round = (hours: number) => Math.round(hours * 100) / 100

/** The Monday of the week a day is in. What is due on its Sunday can be started then. */
export const weekOf = (date: string) =>
  addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))

export const daysOf = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

/** Whether all of a week is off. */
export const isOff = ({ off }: Pick<Work, 'off'>, monday: string) =>
  daysOf(monday).every((date) => off.includes(date))

/** The hours of the week a day is in, or nothing when there is no limit. */
export function hoursIn(work: Pick<Work, 'hours' | 'off' | 'weeks'>, date: string): number | null {
  const monday = weekOf(date)
  if (isOff(work, monday)) return 0
  return work.weeks[monday] ?? work.hours
}

export const bookedIn = (work: Work, date: string) => work.booked[weekOf(date)] ?? 0

/** The hours still free in the week a day is in, or nothing when there is no limit. */
export function freeIn(work: Work, date: string): number | null {
  const hours = hoursIn(work, date)
  return hours === null ? null : round(hours - bookedIn(work, date))
}

/** How many of something can still be made for a day, or nothing when there is no limit. */
export function mostFor(each: Product['hours'], free: number | null | undefined): number | null {
  if (!each || free === null || free === undefined) return null
  return Math.max(0, Math.floor(round(free / each)))
}

export const inHours = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`

/** How full a week is, in words. */
export function weekWords(work: Work, date: string) {
  const [hours, booked] = [hoursIn(work, date), bookedIn(work, date)]
  if (hours === null) return `${inHours(booked)} booked`
  return `${booked} of ${inHours(hours)} booked`
}
