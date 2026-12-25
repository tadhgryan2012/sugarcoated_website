import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import React, { cache } from 'react'

import { ProductGrid } from '@/components/ProductGrid'
import { shopSections } from '@/lib/shop'
import { workFor } from '@/lib/work'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ category: string }> }

/** Sections there were before, which are still linked to. */
const before = ['booking-links', 'products']

const find = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  const where = { slug: { equals: slug } }
  const [section] = (await payload.find({ collection: 'shop-sections', where, limit: 1 })).docs
  if (!section) return undefined
  const [filled] = await shopSections(payload, await workFor(payload), {
    id: { equals: section.id },
  })
  return { section, products: filled?.products ?? [] }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find((await params).category)
  if (!found) return { title: 'Page not found' }
  const { title, slug } = found.section
  return { title, alternates: { canonical: `/product-category/${slug}` } }
}

export default async function ShopSectionPage({ params }: Props) {
  const { category } = await params
  const found = await find(category)
  if (!found && before.includes(category)) redirect('/shop')
  if (!found) notFound()
  const { section, products } = found

  return (
    <main className="shop">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/shop">Shop</Link> / {section.title}
      </nav>
      <h1>{section.title}</h1>
      {section.text && <p className="shop-text">{section.text}</p>}
      {products.length ? (
        <ProductGrid products={products} level="h2" />
      ) : (
        <p>There is nothing here at the moment.</p>
      )}
    </main>
  )
}
