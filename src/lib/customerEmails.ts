import type { Payload } from 'payload'

import type { Order } from '@/payload-types'

import { canEmail } from './mailbox'
import { customerEmails, type EmailKind } from './emailWords'
import { addDays, balanceDay, day, euro, showDay, sums, todayInIreland } from './orders'
import { siteAddress } from './stripe'

const long = (date: string) => showDay(date, { weekday: 'long', month: 'long' })

const firstOf = (name?: string | null) =>
  name && !name.includes('@') ? name.trim().split(/\s+/)[0] : 'there'

async function wordsOf(payload: Payload, kind: EmailKind) {
  const settings = await payload.findGlobal({ slug: 'customer-emails' })
  const chosen = settings[kind] as { subject?: string | null; message?: string | null } | undefined
  const usual = customerEmails[kind]
  return {
    subject: chosen?.subject || usual.subject,
    message: chosen?.message || usual.message,
  }
}

const fill = (words: string, values: Record<string, string>) =>
  words.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(values, name) ? values[name] : all))

const line = (words: string) => words.replace(/[\r\n]+/g, ' ')

/** The admin's own address, where answers go. */
export async function replyTo(payload: Payload) {
  return (await payload.findGlobal({ slug: 'form-settings' })).sendTo ?? undefined
}

/** The day of an order, or of each of some. */
function datesOf(orders: Order[]) {
  const dated = orders.flatMap(({ title, dueDate, dueTime }) => {
    const due = day(dueDate)
    return due ? [{ title, words: long(due) + (dueTime ? `, ${dueTime}` : '') }] : []
  })
  if (!dated.length) {
    return orders.every(({ progress }) => progress === 'finished') ? 'ready now' : 'to be agreed'
  }
  const same = new Set(dated.map(({ words }) => words)).size === 1
  return same ? dated[0].words : dated.map(({ title, words }) => `${title}: ${words}`).join('; ')
}

export type Outcome = 'sent' | 'none' | 'already' | 'no address' | 'failed'

/**
 * Emails the customer of an order. The key says what it is for: the same one is never sent twice.
 * Without an email account nothing leaves. While trying the site out it is still kept under Sent
 * emails, to see what would have been said.
 */
export async function emailCustomer(
  payload: Payload,
  id: number,
  kind: EmailKind,
  key: string,
): Promise<Outcome> {
  const account = await canEmail(payload)
  if (!account && process.env.NODE_ENV === 'production') return 'none'

  const order = await payload.findByID({ collection: 'orders', id, depth: 1 })
  const customer = typeof order.customer === 'object' ? order.customer : null
  if (!customer?.email) return 'no address'
  // A receipt is for everything that was paid for together.
  const orders =
    kind === 'receipt' && order.basket
      ? (
          await payload.find({
            collection: 'orders',
            where: { basket: { equals: order.basket } },
            sort: 'id',
            depth: 0,
            pagination: false,
          })
        ).docs
      : [order]
  let [paid, owed] = [0, 0]
  let total: number | null = 0
  for (const one of orders) {
    const where = { order: { equals: one.id } }
    const { docs } = await payload.find({ collection: 'payments', where, pagination: false })
    const money = sums(one, docs)
    paid += money.paid
    owed += money.owed
    total = money.total === null ? null : total
  }
  const by = balanceDay(order)
  const values = {
    name: firstOf(customer.name),
    order: orders.map(({ title }) => title ?? 'your order').join(', '),
    date: datesOf(orders),
    paid: euro(paid),
    owed: total === null ? 'to be agreed' : owed ? euro(owed) : 'nothing',
    payby: by ? long(by) : 'the day it is due',
    link: `${siteAddress()}/pay/${order.token}`,
  }
  const words = await wordsOf(payload, kind)
  const email = {
    to: customer.email,
    subject: line(fill(words.subject, values)),
    text: fill(words.message, values),
  }

  // Kept first, so that two at once cannot both send it.
  const known = await payload.count({ collection: 'sent-emails', where: { key: { equals: key } } })
  if (known.totalDocs) return 'already'
  let kept: number
  try {
    const data = { ...email, order: id, key, state: account ? 'sending' : 'none' } as const
    kept = (await payload.create({ collection: 'sent-emails', data })).id
  } catch {
    return 'already'
  }
  if (!account) return 'none'
  try {
    await payload.sendEmail({ ...email, replyTo: await replyTo(payload) })
  } catch (error) {
    payload.logger.error({ err: error }, 'An email to a customer could not be sent')
    await payload.delete({ collection: 'sent-emails', id: kept })
    return 'failed'
  }
  await payload.update({ collection: 'sent-emails', id: kept, data: { state: 'sent' } })
  return 'sent'
}

/** After a card payment on the website. Never throws: the payment is what matters. */
export async function emailReceipt(payload: Payload, order: number, session: string) {
  try {
    const { receipt } = await payload.findGlobal({ slug: 'customer-emails' })
    if (receipt?.on === false) return
    await emailCustomer(payload, order, 'receipt', `receipt-${session}`)
  } catch (error) {
    payload.logger.error({ err: error }, 'A receipt could not be emailed')
  }
}

/** The reminders that an order should have by now. */
export function remindersFor(
  order: Order,
  owed: number,
  days: { balance?: number | null; soon?: number | null },
  today: string,
) {
  const open = !['finished', 'cancelled'].includes(order.progress ?? '')
  // Not on the day it was made: they have only just been told.
  if (!open || order.noReminders || todayInIreland(new Date(order.createdAt)) >= today) return []
  const found: { kind: 'balance' | 'soon'; key: string }[] = []
  const between = (date: string | null, before?: number | null) =>
    date !== null && typeof before === 'number' && today >= addDays(date, -before) && today <= date
  const by = balanceDay(order)
  if (owed > 0 && between(by, days.balance)) {
    found.push({ kind: 'balance', key: `balance-${order.id}-${by}` })
  }
  const due = day(order.dueDate)
  if (between(due, days.soon)) found.push({ kind: 'soon', key: `soon-${order.id}-${due}` })
  return found
}

/** Sends the reminders that are due. Safe to run any number of times. */
export async function sendReminders(payload: Payload, now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Dublin',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  )
  if (hour < 9 || hour >= 20) return 0
  const { balance, soon } = await payload.findGlobal({ slug: 'customer-emails' })
  if (!balance?.on && !soon?.on) return 0

  const today = todayInIreland(now)
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      dueDate: { greater_than_equal: `${today}T00:00:00.000Z` },
      progress: { not_in: ['finished', 'cancelled'] },
    },
    depth: 0,
    pagination: false,
  })
  let sent = 0
  for (const order of docs) {
    const where = { order: { equals: order.id } }
    const paid = await payload.find({ collection: 'payments', where, depth: 0, pagination: false })
    const wanted = remindersFor(
      order,
      sums(order, paid.docs).owed,
      { balance: balance?.on ? balance.days : null, soon: soon?.on ? soon.days : null },
      today,
    )
    for (const { kind, key } of wanted) {
      const outcome = await emailCustomer(payload, order.id, kind, key)
      if (outcome === 'sent' || outcome === 'none') sent++
    }
  }
  return sent
}

/** Sends one with made-up details to the admin's own address. Gives what to tell them. */
export async function exampleEmail(payload: Payload, kind: EmailKind) {
  if (!(await canEmail(payload))) {
    return 'The site has no email account to send from yet, so nothing can be sent. Add one under Your email account.'
  }
  const to = await replyTo(payload)
  if (!to) return 'First add your email address under Emails, Your email account.'
  const values = {
    name: 'Mary',
    order: 'Unicorn cake',
    date: `${long(addDays(todayInIreland(), 7))}, 4pm`,
    paid: '€25',
    owed: '€100',
    payby: long(addDays(todayInIreland(), 7)),
    link: `${siteAddress()}/pay/example`,
  }
  const words = await wordsOf(payload, kind)
  try {
    await payload.sendEmail({
      to,
      subject: line(fill(words.subject, values)),
      text: fill(words.message, values),
    })
    return `Sent to ${to}.`
  } catch (error) {
    payload.logger.error({ err: error }, 'An example could not be sent')
    return 'The email could not be sent. Please check the email account.'
  }
}
