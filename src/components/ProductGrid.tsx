import Link from 'next/link'
import React from 'react'

import { priceAndDetails } from '@/lib/shop'
import type { Product } from '@/payload-types'

import { loaded, Picture } from './blocks/Picture'
import { BuyForm } from './BuyForm'

/** A card for each product, in the order given. */
export function ProductGrid({
  products,
  level: Name,
}: {
  products: Product[]
  level: 'h2' | 'h3'
}) {
  return (
    <ul className="product-grid">
      {products.map((product) => {
        const { name, slug, description } = product
        const { price } = priceAndDetails(product)
        const image = loaded(product.image)
        const href = slug && `/product/${slug}`
        const picture = (
          <div className="product-card-picture">
            {image && <Picture media={image} sizes="(max-width: 767px) 50vw, 252px" />}
          </div>
        )
        return (
          <li key={product.id}>
            <article>
              {/* The name below is the same link, so this one is only for the mouse. */}
              {href ? (
                <Link href={href} tabIndex={-1} aria-hidden="true">
                  {picture}
                </Link>
              ) : (
                picture
              )}
              <Name>{href ? <Link href={href}>{name}</Link> : name}</Name>
              {price && <p className="price">{price}</p>}
              {description && <p className="product-card-text">{description}</p>}
              <BuyForm product={product} />
              {href && typeof product.price !== 'number' && (
                <Link className="shop-button" href={href} aria-label={`View details of ${name}`}>
                  View details
                </Link>
              )}
            </article>
          </li>
        )
      })}
    </ul>
  )
}
