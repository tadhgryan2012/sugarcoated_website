'use client'

import Link from 'next/link'
import React, { useState } from 'react'

import type { Shown } from '@/lib/basket'
import { euro, showDay } from '@/lib/orders'

import { useReady } from './useReady'

const long = (date: string) => showDay(date, { weekday: 'long', month: 'long' })
const money = (cents: number) => euro(cents / 100)
const how = { collect: 'Collect', deliver: 'Delivery', attend: '' }

/** What is in the basket, and everything that is asked before paying for it. */
export function BasketForm({ first, collection }: { first: Shown; collection?: string | null }) {
  const [shown, setShown] = useState(first)
  const [codes, setCodes] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setBusy] = useState(false)
  const ready = useReady()
  const busy = !ready || sending
  const { lines, problems, discount, gifts, delivery, total, later, card, delivers, phone } = shown

  /** Looks at it again, after something was taken out or a code was typed. */
  const look = async (change: { remove?: number; codes?: string[] }) => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/basket', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ remove: change.remove, codes: change.codes ?? codes }),
      })
      const answer = await response.json()
      if (!response.ok) setMessage(answer.error)
      else {
        const now = answer as Shown
        setShown(now)
        const count = now.lines.length + now.problems.length
        window.dispatchEvent(new CustomEvent('basket', { detail: count }))
        // A code that does not work changes nothing.
        const [problem] = now.codeProblems
        if (problem) setMessage(problem)
        if (change.codes && !problem) {
          setCodes(change.codes)
          setTyped('')
        }
      }
    } catch {
      setMessage('That did not work. Please check your internet connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    form.set('card', String(card))
    for (const code of codes) form.append('code', code)
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/checkout', { method: 'POST', body: form })
      const answer = await response.json()
      if (response.ok) return void window.location.assign(answer.url)
      setMessage(answer.error)
    } catch {
      setMessage('That did not work. Please check your internet connection and try again.')
    }
    setBusy(false)
  }

  if (!lines.length && !problems.length) {
    return (
      <p>
        There is nothing in it yet. <Link href="/shop">Go to the shop</Link>.
      </p>
    )
  }
  const remove = (item: number, name: string) => (
    <button
      type="button"
      className="basket-remove"
      aria-label={`Remove ${name}`}
      disabled={busy}
      onClick={() => look({ remove: item })}
    >
      Remove
    </button>
  )
  const collects = lines.some((line) => line.handover === 'collect' && line.day)

  return (
    <>
      <ul className="basket-lines">
        {problems.map(({ item, name, words }) => (
          <li key={item} className="basket-problem">
            <div>
              <strong>{name}</strong>
              <p role="alert">{words} Please remove it to go on.</p>
            </div>
            {remove(item, name)}
          </li>
        ))}
        {lines.map((line) => (
          <li key={line.item}>
            <div>
              <Link href={line.href}>
                <strong>{line.title}</strong>
              </Link>
              {line.day && (
                <p>{[how[line.handover], long(line.day), line.time].filter(Boolean).join(', ')}</p>
              )}
              {!line.day && line.handover === 'deliver' && <p>Delivery</p>}
              {line.people && <p>{line.people === 1 ? '1 person' : `${line.people} people`}</p>}
              {line.chosen && <p className="basket-chosen">{line.chosen}</p>}
              {line.pictures > 0 && <p>With your picture</p>}
            </div>
            <span className="basket-price">
              {money(line.price)}
              {line.onTheDay && <small>Paid on the day</small>}
              {line.deposit > 0 && <small>Deposit {money(line.deposit)}</small>}
            </span>
            {remove(line.item, line.title)}
          </li>
        ))}
      </ul>
      <p>
        <Link href="/shop">Add something else</Link>
      </p>

      {lines.length > 0 && !problems.length && (
        <form className="order-form" onSubmit={send}>
          <fieldset className="order-ready" disabled={!ready}>
            <div className="order-question basket-code">
              <label>
                <span>Gift card or discount code (optional)</span>
                <input
                  type="text"
                  value={typed}
                  maxLength={100}
                  autoComplete="off"
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    e.preventDefault()
                    if (typed.trim()) look({ codes: [...codes, typed.trim()] })
                  }}
                />
              </label>
              <button
                type="button"
                className="shop-button"
                disabled={busy || !typed.trim()}
                onClick={() => look({ codes: [...codes, typed.trim()] })}
              >
                Use it
              </button>
            </div>

            <dl className="order-total">
              {delivery > 0 && (
                <div>
                  <dt>Delivery</dt>
                  <dd>{money(delivery)}</dd>
                </div>
              )}
              {discount && (
                <div>
                  <dt>Discount {discount.code}</dt>
                  <dd>{money(-discount.amount)}</dd>
                </div>
              )}
              <div>
                <dt>Total</dt>
                <dd>
                  <strong>{money(total)}</strong>
                </dd>
              </div>
              {later > 0 && (
                <div>
                  <dt>To pay later</dt>
                  <dd>{money(later)}</dd>
                </div>
              )}
              {gifts.map(({ code, amount }) => (
                <div key={code}>
                  <dt>Gift card {code}</dt>
                  <dd>{money(-amount)}</dd>
                </div>
              ))}
              {(later > 0 || gifts.length > 0) && (
                <div>
                  <dt>To pay now</dt>
                  <dd>
                    <strong>{money(card)}</strong>
                  </dd>
                </div>
              )}
            </dl>
            {codes.length > 0 && (
              <button
                type="button"
                className="basket-remove"
                disabled={busy}
                onClick={() => look({ codes: [] })}
              >
                Use no codes
              </button>
            )}

            <fieldset>
              <legend>Your details</legend>
              <div className="order-question">
                <label>
                  <span>Name</span>
                  <input name="name" type="text" required maxLength={200} autoComplete="name" />
                </label>
              </div>
              <div className="order-question">
                <label>
                  <span>Email</span>
                  <input name="email" type="email" required maxLength={200} autoComplete="email" />
                </label>
              </div>
              <div className="order-question">
                <label>
                  <span>Phone{!phone && ' (optional)'}</span>
                  <input
                    name="phone"
                    type="tel"
                    required={phone}
                    maxLength={40}
                    autoComplete="tel"
                  />
                </label>
              </div>
              {delivers && (
                <div className="order-question">
                  <label>
                    <span>Delivery address</span>
                    <textarea
                      name="address"
                      rows={3}
                      required
                      maxLength={500}
                      autoComplete="street-address"
                    />
                  </label>
                </div>
              )}
            </fieldset>
            {collects && collection && <p className="order-note">{collection}</p>}

            <label className="choice">
              <input type="checkbox" name="terms" required />
              <span>
                I accept the{' '}
                <a href="/terms-and-conditions" target="_blank">
                  terms and conditions
                </a>
                {lines.some((line) => line.deposit > 0) && '. Deposits are not refundable'}
              </span>
            </label>
            <button className="shop-button order-pay" disabled={busy}>
              {sending ? 'One moment…' : card ? `Pay ${money(card)}` : 'Place the order'}
            </button>
            {card > 0 && (
              <p className="order-note">You pay by card on a secure page run by Stripe.</p>
            )}
          </fieldset>
        </form>
      )}
      <p className="basket-message" role="alert">
        {message}
      </p>
    </>
  )
}
