import React from 'react'

import type { Product } from '@/payload-types'

/** Only products with a price can be bought. */
export function BuyForm({ product }: { product: Product }) {
  if (typeof product.price !== 'number') return null
  const soldOut = product.stock === 0

  return (
    <form action="/api/checkout" method="post">
      <input type="hidden" name="id" value={product.id} />
      <button className="shop-button" disabled={soldOut}>
        {soldOut ? 'Sold out' : 'Buy now'}
      </button>
    </form>
  )
}
