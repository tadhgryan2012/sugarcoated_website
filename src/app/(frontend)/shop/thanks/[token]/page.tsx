import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import { checkoutByToken, settle } from '@/lib/checkout'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Thank you',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

/** Where Stripe sends someone who paid in the shop. Leads on to their order. */
export default async function Thanks({ params }: { params: Promise<{ token: string }> }) {
  const payload = await getPayload({ config })
  const checkout = await checkoutByToken(payload, (await params).token)
  const found =
    checkout &&
    (await settle(payload, checkout).catch((error) => {
      payload.logger.error({ err: error }, 'Stripe could not be asked about a payment')
      return { order: undefined }
    }))
  if (found?.order) {
    const order = await payload.findByID({ collection: 'orders', id: found.order, depth: 0 })
    redirect(`/pay/${order.token}?back=1`)
  }
  return (
    <main className="pay">
      <h1>{checkout ? 'Nearly there' : 'Nothing here'}</h1>
      <p className="pay-note" role="status">
        {checkout
          ? 'Your payment is not confirmed yet. Reload this page in a minute.'
          : 'This page is no longer in use.'}
      </p>
      <p>
        If you need help, please <Link href="/contact">contact Lisa</Link>.
      </p>
    </main>
  )
}
