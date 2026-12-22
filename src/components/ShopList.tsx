import Link from 'next/link'
import type { Where } from 'payload'
import { getPayload } from 'payload'
import React from 'react'

import { shopOrder } from '@/lib/shop'
import config from '@/payload.config'

import { ProductGrid } from './ProductGrid'

/** The shop, or one section of it. */
export async function ShopList({ title, where }: { title: string; where?: Where }) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'products',
    where,
    sort: shopOrder,
    pagination: false,
    depth: 1,
  })

  return (
    <main className="shop">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / {title}
      </nav>
      <h1>{title}</h1>
      {docs.length ? (
        <>
          <p>
            {docs.length === 1 ? 'Showing the only result' : `Showing all ${docs.length} results`}
          </p>
          <ProductGrid products={docs} level="h2" />
        </>
      ) : (
        <p className="shop-empty">No products were found.</p>
      )}
    </main>
  )
}
