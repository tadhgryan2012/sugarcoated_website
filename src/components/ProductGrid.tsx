import Link from 'next/link'
import React from 'react'

import { addressOf, missing, priceAndDetails, words } from '@/lib/shop'
import type { Shown } from '@/lib/shopSections'

import { loaded, Picture } from './blocks/Picture'

/** The words on a card's button: what happens next. */
function next(product: Shown) {
  if (product.sells === 'ask') return product.askLabel || 'Ask about this'
  if (missing(product)) return 'View details'
  return { item: 'Order', class: 'See dates and book', download: 'Buy', gift: 'Choose an amount' }[
    product.sells ?? 'item'
  ]
}

/** A card for each product, in the order given. */
export function ProductGrid({ products, level: Name }: { products: Shown[]; level: 'h2' | 'h3' }) {
  return (
    <ul className="product-grid">
      {products.map((product) => {
        const { name, description } = product
        const { price } = priceAndDetails(product)
        const image = loaded(product.image)
        const href = addressOf(product)
        return (
          <li key={product.id} className={product.not ? 'product-gone' : undefined}>
            <article>
              {/* The name below is the same link, so this one is only for the mouse. */}
              <Link href={href} tabIndex={-1} aria-hidden="true">
                <div className="product-card-picture">
                  {image && <Picture media={image} sizes="(max-width: 767px) 50vw, 252px" />}
                </div>
              </Link>
              <Name>
                <Link href={href}>{name}</Link>
              </Name>
              {price && <p className="price">{price}</p>}
              {description && <p className="product-card-text">{description}</p>}
              {product.not ? (
                <span className="shop-button">{words[product.not]}</span>
              ) : (
                <Link
                  className="shop-button"
                  href={(product.sells === 'ask' && product.askLink) || href}
                  aria-label={`${next(product)}: ${name}`}
                >
                  {next(product)}
                </Link>
              )}
            </article>
          </li>
        )
      })}
    </ul>
  )
}
