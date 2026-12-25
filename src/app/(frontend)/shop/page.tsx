import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'
import React from 'react'

import { ProductGrid } from '@/components/ProductGrid'
import { shopSections } from '@/lib/shop'
import { workFor } from '@/lib/work'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Shop', alternates: { canonical: '/shop' } }

/** Everything in the shop, in its sections. */
export default async function Shop() {
  const payload = await getPayload({ config })
  const [{ title, text }, sections] = await Promise.all([
    payload.findGlobal({ slug: 'shop-settings' }),
    workFor(payload).then((work) => shopSections(payload, work)),
  ])

  return (
    <main className="shop">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / Shop
      </nav>
      <h1>{title || 'Shop'}</h1>
      {text && <p className="shop-text">{text}</p>}
      {sections.length > 1 && (
        <nav className="shop-sections" aria-label="Shop sections">
          {sections.map(({ id, title: name }) => (
            <a key={id} href={`#section-${id}`}>
              {name}
            </a>
          ))}
        </nav>
      )}
      {sections.map((section) => (
        <section key={section.id} id={`section-${section.id}`}>
          <h2>{section.title}</h2>
          {section.text && <p className="shop-text">{section.text}</p>}
          <ProductGrid products={section.products} level="h3" />
        </section>
      ))}
      {!sections.length && <p>There is nothing in the shop at the moment.</p>}
    </main>
  )
}
