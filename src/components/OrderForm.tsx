'use client'

import React, { useState } from 'react'

import { euro, showDay } from '@/lib/orders'
import { basket, type Chosen, type Choice } from '@/lib/shop'
import type { Product } from '@/payload-types'

import { DayPicker } from './DayPicker'

type Shown = Pick<
  Product,
  'id' | 'sells' | 'when' | 'price' | 'deposit' | 'delivery' | 'choices' | 'weekdays'
>
export type Date = { id: string; date: string; time?: string | null; left: number }

type Props = {
  product: Shown
  /** The days it can be ready, by how it is handed over. */
  days: { collect: string[]; deliver: string[] }
  /** The dates of a class. */
  dates: Date[]
  /** How many there are, if there is a limit. */
  left: number | null
  collection?: string | null
}

const more = (price?: number | null) => (price ? ` (+${euro(price)})` : '')

/** One question about what is ordered. */
function Question({ choice, onPick }: { choice: Choice; onPick: (answer: string) => void }) {
  const name = `choice-${choice.id}`
  const common = {
    name,
    required: Boolean(choice.required),
    'aria-describedby': choice.help ? `${name}-help` : undefined,
  }
  const help = choice.help && <small id={`${name}-help`}>{choice.help}</small>

  if (choice.type === 'tick') {
    return (
      <div className="order-question">
        <label className="choice">
          <input
            {...common}
            type="checkbox"
            required={false}
            onChange={(e) => onPick(e.target.checked ? 'yes' : '')}
          />
          {choice.label}
          {more(choice.price)}
        </label>
        {help}
      </div>
    )
  }
  return (
    <div className="order-question">
      <label>
        <span>
          {choice.label}
          {!choice.required && ' (optional)'}
        </span>
        {choice.type === 'pick' ? (
          <select {...common} defaultValue="" onChange={(e) => onPick(e.target.value)}>
            <option value="">Please choose</option>
            {choice.options?.map((option) => (
              <option key={option.id} value={option.id!}>
                {option.label}
                {more(option.price)}
              </option>
            ))}
          </select>
        ) : choice.type === 'text' ? (
          <textarea {...common} rows={4} maxLength={3000} />
        ) : choice.type === 'picture' ? (
          <input {...common} type="file" accept="image/*" />
        ) : (
          <input {...common} type="text" maxLength={300} />
        )}
      </label>
      {help}
    </div>
  )
}

/** Everything that is asked before paying for something in the shop. */
export function OrderForm({ product, days, dates, left, collection }: Props) {
  const kind = product.sells ?? 'item'
  const [chosen, setChosen] = useState<Chosen>({})
  const [quantity, setQuantity] = useState('1')
  const [delivered, setDelivered] = useState(false)
  const [day, setDay] = useState('')
  const [date, setDate] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const asksDay = kind === 'item' && product.when !== 'none'
  const delivers = kind === 'item' && typeof product.delivery === 'number'
  const count = Math.max(1, Math.floor(Number(quantity)) || 1)
  const sum = basket(product, chosen, count, delivered)
  const most = kind === 'class' ? dates.find(({ id }) => id === date)?.left : left

  const pickDay = (picked: string) => {
    setDay(picked)
    setMessage('')
  }

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (asksDay && !day) return setMessage('Please choose a day.')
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

  return (
    <form className="order-form" onSubmit={send}>
      <input type="hidden" name="product" value={product.id} />

      {kind === 'class' && (
        <fieldset>
          <legend>Choose a date</legend>
          {dates.map((item) => (
            <label key={item.id} className="choice order-date">
              <input
                type="radio"
                name="session"
                value={item.id}
                required
                disabled={item.left < 1}
                onChange={() => setDate(item.id)}
              />
              <span>
                <strong>{showDay(item.date, { weekday: 'long', month: 'long' })}</strong>
                {item.time && `, ${item.time}`}
              </span>
              <small>
                {item.left < 1
                  ? 'Full'
                  : item.left === 1
                    ? '1 place left'
                    : `${item.left} places left`}
              </small>
            </label>
          ))}
        </fieldset>
      )}

      {product.choices?.map((choice) => (
        <Question
          key={choice.id}
          choice={choice}
          onPick={(answer) => setChosen({ ...chosen, [choice.id!]: answer })}
        />
      ))}

      {kind !== 'download' && (
        <div className="order-question">
          <label>
            <span>{kind === 'class' ? 'How many people' : 'How many'}</span>
            <input
              type="number"
              name="quantity"
              min={1}
              max={Math.min(50, most ?? 50) || 1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
        </div>
      )}

      {delivers && (
        <fieldset>
          <legend>How will you get it?</legend>
          {(['collect', 'deliver'] as const).map((way) => (
            <label key={way} className="choice">
              <input
                type="radio"
                name="handover"
                value={way}
                checked={delivered === (way === 'deliver')}
                onChange={() => {
                  setDelivered(way === 'deliver')
                  setDay('')
                }}
              />
              {way === 'collect' ? 'I will collect it' : `Deliver it${more(product.delivery)}`}
            </label>
          ))}
        </fieldset>
      )}
      {delivered && (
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

      {asksDay && (
        <fieldset>
          <legend>
            {delivered ? 'Which day do you need it by?' : 'Which day will you collect it?'}
          </legend>
          <input type="hidden" name="date" value={day} />
          <DayPicker days={delivered ? days.deliver : days.collect} value={day} onPick={pickDay} />
        </fieldset>
      )}
      {kind === 'item' && !delivered && collection && <p className="order-note">{collection}</p>}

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
            <span>Phone{kind === 'download' && ' (optional)'}</span>
            <input
              name="phone"
              type="tel"
              required={kind !== 'download'}
              maxLength={40}
              autoComplete="tel"
            />
          </label>
        </div>
      </fieldset>

      <label className="choice">
        <input type="checkbox" name="terms" required />
        <span>
          I accept the{' '}
          <a href="/terms-and-conditions" target="_blank">
            terms and conditions
          </a>
          {sum.deposit > 0 && '. Deposits are not refundable'}
        </span>
      </label>

      <dl className="order-total">
        {sum.extras.length > 0 && (
          <div>
            <dt>Price</dt>
            <dd>{euro(sum.price)}</dd>
          </div>
        )}
        {sum.extras.map((extra) => (
          <div key={extra.label}>
            <dt>{extra.label}</dt>
            <dd>{euro(extra.price)}</dd>
          </div>
        ))}
        <div>
          <dt>Total</dt>
          <dd>
            <strong>{euro(sum.total)}</strong>
          </dd>
        </div>
        {sum.deposit > 0 && sum.deposit < sum.total && (
          <div>
            <dt>To pay later</dt>
            <dd>{euro((Math.round(sum.total * 100) - Math.round(sum.deposit * 100)) / 100)}</dd>
          </div>
        )}
      </dl>

      <button className="shop-button order-pay" disabled={busy}>
        {busy ? 'One moment…' : `Pay ${sum.deposit ? 'the deposit, ' : ''}${euro(sum.now)}`}
      </button>
      <p role="alert">{message}</p>
      <p className="order-note">You pay by card on a secure page run by Stripe.</p>
    </form>
  )
}
