import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { siteAddress, stripeFor } from '@/lib/stripe'

import { StripeKeyForm } from './StripeKeyForm'

import './orders.css'

export async function StripeKey({ payload }: UIFieldServerProps) {
  const { ending, real } = await payload.findGlobal({ slug: 'card-payments' })
  const fromFile = !ending && Boolean(await stripeFor(payload))
  return (
    <div className="order-box">
      {ending ? (
        <p>
          <strong>Connected to Stripe.</strong> The key ends in {ending}.{' '}
          {real
            ? 'Real payments are taken.'
            : 'This is a test key: customers cannot really pay until you add the live one.'}
        </p>
      ) : fromFile ? (
        <p>
          Card payments use the key in the site&rsquo;s own settings file. One added here is used
          instead.
        </p>
      ) : (
        <p>Customers cannot pay by card until you add your Stripe key.</p>
      )}
      <StripeKeyForm connected={Boolean(ending)} />
      <p>
        In Stripe, open{' '}
        <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noreferrer">
          Developers, API keys
        </a>{' '}
        and copy the <strong>secret key</strong>. It is stored encrypted and never shown again. Do
        not send it to anyone.
      </p>
      {!siteAddress().startsWith('https://') && (
        <p>
          On your own computer, a payment shows once the customer returns to their payment page or
          you open the order.
        </p>
      )}
    </div>
  )
}
