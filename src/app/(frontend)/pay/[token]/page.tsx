import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'
import React from 'react'

import { balanceDay, day, euro, showDay, sums } from '@/lib/orders'
import { downloadsOf } from '@/lib/downloads'
import { checkOpen, orderByToken, paymentsOf } from '@/lib/payments'
import { stripeFor } from '@/lib/stripe'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

// The address is what keeps this private, so it is not passed on to anyone.
export const metadata: Metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const problems: Record<string, string> = {
  terms: 'Please tick the box to accept the terms and conditions.',
  waiting: 'Your bank is still confirming your payment. Please check again a little later.',
  card: 'The payment page could not be opened. Please try again, or contact Lisa.',
}

type Props = {
  params: Promise<{ token: string }>
  searchParams: Promise<{ back?: string; problem?: string }>
}

const long = (date: string) => showDay(date, { weekday: 'long', month: 'long', year: 'numeric' })

export default async function PayPage({ params, searchParams }: Props) {
  const { token } = await params
  const { back, problem } = await searchParams
  const payload = await getPayload({ config })
  const order = await orderByToken(payload, token)
  if (!order) {
    return (
      <main className="pay">
        <h1>This link is no longer in use</h1>
        <p>
          Please ask Lisa for a new one, or <Link href="/contact">get in touch</Link>.
        </p>
      </main>
    )
  }

  await checkOpen(payload, order).catch((error) =>
    payload.logger.error({ err: error }, 'Stripe could not be asked about a payment'),
  )
  const payments = await paymentsOf(payload, order.id)
  const { total, paid, owed, depositLeft, state } = sums(order, payments)
  const cards = Boolean(await stripeFor(payload))
  const [files, shop] = await Promise.all([
    downloadsOf(payload, order),
    payload.findGlobal({ slug: 'shop-settings' }),
  ])

  // Only what the customer needs: this page is open to whoever has its address.
  const customer = typeof order.customer === 'object' ? order.customer?.name : undefined
  const first = customer && !customer.includes('@') ? customer.trim().split(/\s+/)[0] : undefined
  const due = day(order.dueDate)
  const by = balanceDay(order)
  const extras = (order.extras ?? []).filter((extra) => extra.label || extra.price)
  const handover = { collect: 'Collection', deliver: 'Delivery', attend: 'Date' }

  const choices = [
    ...(depositLeft && depositLeft !== owed
      ? [{ what: 'deposit', label: `Pay the deposit, ${euro(depositLeft)}` }]
      : []),
    ...(owed
      ? [{ what: 'all', label: `Pay ${paid ? 'the rest' : 'in full'}, ${euro(owed)}` }]
      : []),
  ]

  return (
    <main className="pay">
      <h1>{first ? `Hello ${first}` : 'Your order'}</h1>
      {back && paid > 0 && (
        <p className="pay-note" role="status">
          Thank you, your payment has been received.
        </p>
      )}
      {back && !paid && (
        <p className="pay-note" role="status">
          Your payment is not confirmed yet. Reload this page in a minute.
        </p>
      )}
      {problem && Object.hasOwn(problems, problem) && (
        <p className="pay-note" role="alert">
          {problems[problem]}
        </p>
      )}

      {files.length > 0 && (
        <section className="pay-files">
          <h2>Your files</h2>
          <ul>
            {files.map((file) => (
              <li key={file.id}>
                <a href={`/api/download/${token}/${file.id}`} download>
                  Download {file.filename}
                </a>
              </li>
            ))}
          </ul>
          <p>Keep the address of this page, to download them again.</p>
        </section>
      )}

      <dl>
        <div>
          <dt>Your order</dt>
          <dd>{order.title}</dd>
        </div>
        {due && (
          <div>
            <dt>{handover[order.handover ?? 'collect']}</dt>
            <dd>
              {long(due)}
              {order.dueTime && `, ${order.dueTime}`}
            </dd>
          </div>
        )}
        {order.session && (
          <div>
            <dt>People</dt>
            <dd>{order.quantity ?? 1}</dd>
          </div>
        )}
        {order.chosen && (
          <div>
            <dt>You chose</dt>
            <dd className="pay-chosen">{order.chosen}</dd>
          </div>
        )}
        {extras.length > 0 && typeof order.price === 'number' && (
          <div>
            <dt>Price</dt>
            <dd>{euro(order.price)}</dd>
          </div>
        )}
        {extras.map((extra) => (
          <div key={extra.id}>
            <dt>{extra.label || 'Extra'}</dt>
            <dd>{euro(extra.price ?? 0)}</dd>
          </div>
        ))}
        <div>
          <dt>Total</dt>
          <dd>{total === null ? 'To be agreed' : euro(total)}</dd>
        </div>
        {payments.map((payment) => (
          <div key={payment.id}>
            <dt>
              {payment.amount < 0 ? 'Returned' : 'Paid'} {showDay(day(payment.date)!)}
            </dt>
            <dd>{euro(Math.abs(payment.amount))}</dd>
          </div>
        ))}
        {total !== null && (
          <div className="pay-owed">
            <dt>Still to pay{owed > 0 && by && ` by ${long(by)}`}</dt>
            <dd>{euro(owed)}</dd>
          </div>
        )}
      </dl>

      {order.kind === 'product' && order.handover === 'collect' && due && shop.collection && (
        <p className="pay-collection">{shop.collection}</p>
      )}

      {choices.length > 0 && cards && (
        <form action="/api/pay" method="post">
          <input type="hidden" name="token" value={token} />
          <label>
            <input type="checkbox" name="terms" required /> I accept the{' '}
            <a href="/terms-and-conditions" target="_blank">
              terms and conditions
            </a>
            {depositLeft > 0 && '. Deposits are not refundable'}
          </label>
          <div className="pay-buttons">
            {choices.map(({ what, label }) => (
              <button key={what} className="button" name="what" value={what}>
                {label}
              </button>
            ))}
          </div>
          <p>You pay by card on a secure page run by Stripe.</p>
        </form>
      )}
      {choices.length > 0 && !cards && (
        <p>
          Card payments are not available at the moment. Please{' '}
          <Link href="/contact">contact Lisa</Link> about how to pay.
        </p>
      )}
      {state === 'paid' && <p>Everything is paid. You can keep this page as your receipt.</p>}
    </main>
  )
}
