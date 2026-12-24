import type { Metadata } from 'next'
import { getPayload } from 'payload'
import React from 'react'

import { BasketForm } from '@/components/BasketForm'
import { showBasket } from '@/lib/basket'
import { basketOf } from '@/lib/basketCookie'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Your basket', robots: { index: false } }

export default async function BasketPage() {
  const payload = await getPayload({ config })
  const [shown, { collection }] = await Promise.all([
    showBasket(payload, await basketOf()),
    payload.findGlobal({ slug: 'shop-settings' }),
  ])
  return (
    <main className="shop basket">
      <h1>Your basket</h1>
      <BasketForm first={shown} collection={collection} />
    </main>
  )
}
