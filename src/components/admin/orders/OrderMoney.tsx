'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'

import { euro, type Sums } from '@/lib/orders'
import type { Payment } from '@/payload-types'

import './orders.css'

const ways = {
  cash: 'Cash',
  bank: 'Bank transfer',
  card: 'Card machine',
  other: 'Another way',
  website: 'Card, on the website',
  giftcard: 'Gift card',
}
type Email = { id: number; subject: string; createdAt: string; state: string }
type Money = {
  sums: Sums
  payments: Payment[]
  link: string
  cards: boolean
  emails: Email[]
}

const ask = async (url: string, method = 'GET', body?: object) => {
  const response = await fetch(url, {
    method,
    ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(answer.errors?.[0]?.message ?? answer.error ?? 'That did not work.')
  }
  return answer
}

/** On an order: its payment link, what has been paid, and a place to record a payment. */
export function OrderMoney() {
  const { id, lastUpdateTime } = useDocumentInfo()
  const [money, setMoney] = useState<Money>()
  const [message, setMessage] = useState('')
  const [amount, setAmount] = useState('')
  const [how, setHow] = useState('cash')
  const [returned, setReturned] = useState(false)
  const [busy, setBusy] = useState(false)
  const url = `/api/orders/${id}`

  const load = useCallback(() => {
    if (!id) return
    return ask(`${url}/money`)
      .then(setMoney)
      .catch(() => setMessage('The payments could not be loaded. Reload the page to try again.'))
  }, [id, url])
  // Again after each save, because the price may have changed.
  useEffect(() => void load(), [load, lastUpdateTime])

  const run = async (work: () => Promise<unknown>, done = '') => {
    setBusy(true)
    setMessage('')
    try {
      await work()
      setMessage(done)
      await load()
    } catch (error) {
      setMessage((error as Error).message)
    }
    setBusy(false)
  }

  if (!id) {
    return (
      <p className="order-box">Save the order to get its payment link and to record payments.</p>
    )
  }
  if (!money) return <p className="order-box">{message || 'Loading the payments…'}</p>

  const { sums, payments, link, cards, emails } = money
  const record = () => {
    const typed = Number(amount.replace(',', '.').replace('€', '').trim())
    if (!(typed > 0)) return setMessage('Type how much, for example 25')
    const data = { order: id, how, amount: returned ? -typed : typed, date: new Date() }
    run(
      async () => {
        await ask('/api/payments', 'POST', data)
        setAmount('')
        setReturned(false)
      },
      `${euro(typed)} ${returned ? 'returned' : 'paid'}: recorded.`,
    )
  }
  const remove = (payment: Payment) => {
    if (!window.confirm(`Remove this payment of ${euro(payment.amount)}?`)) return
    run(() => ask(`/api/payments/${payment.id}`, 'DELETE'), 'Removed.')
  }
  const copy = () =>
    run(async () => {
      try {
        await navigator.clipboard.writeText(link)
      } catch {
        throw new Error('Copy the link from the box by hand.')
      }
    }, 'Copied. Paste it into your chat with the customer.')
  const replace = () => {
    if (!window.confirm('The link you already sent will stop working. Make a new one?')) return
    run(() => ask(`${url}/new-link`, 'POST'), 'This is a new link. The old one no longer works.')
  }

  const small = 'btn btn--size-small btn--style-'
  return (
    <section className="order-box" aria-label="Payments">
      <dl className="order-sums">
        {(
          [
            ['Total', sums.total === null ? 'Not agreed' : euro(sums.total)],
            ['Paid', euro(sums.paid)],
            sums.over ? ['Too much paid', euro(sums.over)] : ['Still owed', euro(sums.owed)],
            ['Deposit', sums.depositLeft ? `${euro(sums.depositLeft)} to pay` : 'Nothing to pay'],
          ] as const
        ).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {sums.state === 'cancelled' ? (
        <p>This order is cancelled, so its payment link does not work.</p>
      ) : (
        <div className="order-link">
          <input
            readOnly
            value={link}
            aria-label="Payment link for this customer"
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className={`${small}primary`} onClick={copy} disabled={busy}>
            Copy payment link
          </button>
          <button
            type="button"
            className={`${small}secondary`}
            onClick={() => run(() => ask(`${url}/email-link`, 'POST'), 'The link was emailed.')}
            disabled={busy}
          >
            Email the link
          </button>
          <button type="button" className={`${small}secondary`} onClick={replace} disabled={busy}>
            Make a new link
          </button>
        </div>
      )}
      {!cards && (
        <p>
          The link cannot take cards yet. Add your Stripe key under{' '}
          <Link href="/admin/globals/card-payments">Card payments</Link>.
        </p>
      )}

      {payments.length > 0 && (
        <ul className="order-payments">
          {payments.map((payment) => (
            <li key={payment.id}>
              <strong>{euro(payment.amount)}</strong>
              <span>
                {payment.amount < 0 ? 'Returned, ' : ''}
                {ways[payment.how]}
              </span>
              <span>{new Date(payment.date).toLocaleDateString('en-IE')}</span>
              <span>{payment.note}</span>
              {!payment.stripeSession && (
                <button type="button" onClick={() => remove(payment)} disabled={busy}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <fieldset className="order-record">
        <legend>Record a payment made another way</legend>
        <label>
          Amount €
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label>
          How
          <select value={how} onChange={(e) => setHow(e.target.value)}>
            {Object.entries(ways)
              .filter(([value]) => value !== 'website' && value !== 'giftcard')
              .map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        <label className="order-tick">
          <input
            type="checkbox"
            checked={returned}
            onChange={(e) => setReturned(e.target.checked)}
          />
          I gave this money back
        </label>
        <button type="button" className={`${small}secondary`} onClick={record} disabled={busy}>
          Record it
        </button>
        {sums.owed > 0 && (
          <button type="button" className="order-all" onClick={() => setAmount(String(sums.owed))}>
            All {euro(sums.owed)}
          </button>
        )}
      </fieldset>
      <p role="status">{message}</p>
      {emails.length > 0 && (
        <details>
          <summary>Emails to this customer ({emails.length})</summary>
          <ul className="order-payments">
            {emails.map((email) => (
              <li key={email.id}>
                <Link href={`/admin/collections/sent-emails/${email.id}`} prefetch={false}>
                  {email.subject}
                </Link>
                <span>{new Date(email.createdAt).toLocaleDateString('en-IE')}</span>
                {email.state === 'none' && <span>Not sent, no email account yet</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
