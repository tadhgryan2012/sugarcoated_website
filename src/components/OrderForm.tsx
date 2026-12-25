'use client'

import React, { useState } from 'react'

import { euro, showDay } from '@/lib/orders'
import { basket, booking, mostOf, type Chosen, type Choice, waysOf } from '@/lib/shop'
import type { Product } from '@/payload-types'

import { DayPicker } from './DayPicker'
import { useReady } from './useReady'

type Shown = Pick<
  Product,
  | 'id'
  | 'sells'
  | 'when'
  | 'price'
  | 'deposit'
  | 'delivery'
  | 'ways'
  | 'choices'
  | 'weekdays'
  | 'amounts'
  | 'booking'
>
export type Date = { id: string; date: string; time?: string | null; left: number | null }

type Props = {
  product: Shown
  /** The days it can be ready, by how it is handed over. */
  days: { collect: string[]; deliver: string[] }
  /** The dates of a class. */
  dates: Date[]
  /** How many of it there is time for, on the days where that is limited. */
  most?: Record<string, number>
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

/** Everything that is asked before something goes in the basket. */
export function OrderForm({ product, days, dates, most = {}, collection }: Props) {
  const kind = product.sells ?? 'item'
  const [chosen, setChosen] = useState<Chosen>({})
  const [quantity, setQuantity] = useState('1')
  const ways = kind === 'item' ? waysOf(product) : []
  const [delivered, setDelivered] = useState(ways.length > 0 && !ways.includes('collect'))
  const [day, setDay] = useState('')
  const [date, setDate] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setBusy] = useState(false)
  const ready = useReady()
  const busy = !ready || sending
  const amounts = kind === 'gift' ? [...(product.amounts ?? [])].sort((a, b) => a - b) : []
  const [amount, setAmount] = useState(amounts[0] ?? 0)

  const asksDay = kind === 'item' && product.when !== 'none'
  const count = Math.max(1, Math.floor(Number(quantity)) || 1)
  const priced = kind === 'gift' ? { ...product, price: amount, deposit: null } : product
  const sum = basket(priced, chosen, count, delivered)
  const places = kind === 'class' ? dates.find(({ id }) => id === date)?.left : null
  const all = delivered ? days.deliver : days.collect
  const open = all.filter((each) => count <= (most[each] ?? count))
  const picked = open.includes(day) ? day : ''
  const largest = Math.max(0, ...all.map((each) => most[each] ?? Infinity))

  const pickDay = (picked: string) => {
    setDay(picked)
    setMessage('')
  }

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (asksDay && !picked) return setMessage('Please choose a day.')
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/basket', { method: 'POST', body: form })
      const answer = await response.json()
      if (response.ok) return void window.location.assign('/basket')
      setMessage(answer.error)
    } catch {
      setMessage('That did not work. Please check your internet connection and try again.')
    }
    setBusy(false)
  }

  return (
    <form className="order-form" onSubmit={send}>
      <fieldset className="order-ready" disabled={!ready}>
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
                  disabled={item.left !== null && item.left < 1}
                  onChange={() => setDate(item.id)}
                />
                <span>
                  <strong>{showDay(item.date, { weekday: 'long', month: 'long' })}</strong>
                  {item.time && `, ${item.time}`}
                </span>
                <small>
                  {item.left === null
                    ? ''
                    : item.left < 1
                      ? 'Full'
                      : item.left === 1
                        ? '1 place left'
                        : `${item.left} places left`}
                </small>
              </label>
            ))}
          </fieldset>
        )}

        {kind === 'gift' && (
          <>
            <div className="order-question">
              <label>
                <span>Amount</span>
                <select
                  name="amount"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                >
                  {amounts.map((value) => (
                    <option key={value} value={value}>
                      {euro(value)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {(
              [
                ['to', 'Who is it for? (optional)'],
                ['from', 'Who is it from? (optional)'],
              ] as const
            ).map(([name, label]) => (
              <div key={name} className="order-question">
                <label>
                  <span>{label}</span>
                  <input name={name} type="text" maxLength={100} />
                </label>
              </div>
            ))}
            <div className="order-question">
              <label>
                <span>Message on it (optional)</span>
                <textarea name="message" rows={3} maxLength={500} />
              </label>
            </div>
          </>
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
                max={Math.min(mostOf(product), places ?? 50) || 1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </label>
          </div>
        )}

        {ways.length === 1 && delivered && (
          <p className="order-note">
            This is delivered{product.delivery ? `, for ${euro(product.delivery)}` : ''}.
            <input type="hidden" name="handover" value="deliver" />
          </p>
        )}
        {ways.length > 1 && (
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
        {asksDay && (
          <fieldset>
            <legend>
              {delivered ? 'Which day do you need it by?' : 'Which day will you collect it?'}
            </legend>
            <input type="hidden" name="date" value={picked} />
            {open.length || !all.length ? (
              <DayPicker days={open} value={picked} onPick={pickDay} />
            ) : (
              <p className="order-note" role="status">
                There is no week with time for that many. The most at once is {largest}.
              </p>
            )}
          </fieldset>
        )}
        {kind === 'item' && !delivered && collection && <p className="order-note">{collection}</p>}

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
              <dt>Deposit, to pay now</dt>
              <dd>{euro(sum.deposit)}</dd>
            </div>
          )}
        </dl>

        {booking(product) === 'place' && sum.total > 0 && (
          <p className="order-note">You book now and pay on the day.</p>
        )}
        <button className="shop-button order-pay" disabled={busy}>
          {sending ? 'One moment…' : 'Add to basket'}
        </button>
        <p role="alert">{message}</p>
        {kind === 'gift' && (
          <p className="order-note">
            You get it as soon as you have paid, to print or send on. It can be spent in parts, on
            anything I make, for five years.
          </p>
        )}
      </fieldset>
    </form>
  )
}
