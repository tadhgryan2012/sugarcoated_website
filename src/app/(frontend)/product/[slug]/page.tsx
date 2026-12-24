import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import React, { cache } from 'react'

import { loaded } from '@/components/blocks/Picture'
import { Prose } from '@/components/blocks/Prose'
import { BuyForm } from '@/components/BuyForm'
import { ProductGrid } from '@/components/ProductGrid'
import { ProductPictures } from '@/components/ProductPictures'
import { inSection, priceAndDetails, shopOrder, shopSections } from '@/lib/shop'
import config from '@/payload.config'
import { publicDeposits } from '@/upgrade/orders'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

const find = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  const where = { slug: { equals: slug } }
  return (await payload.find({ collection: 'products', where, limit: 1 })).docs[0]
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await find((await params).slug)
  if (!product) return { title: 'Page not found' }

  const shared = loaded(product.image)?.url
  return {
    title: product.name,
    ...(product.hideFromSearch && { robots: { index: false } }),
    ...(product.description && { description: product.description }),
    ...(shared && { openGraph: { title: product.name, images: [shared] } }),
  }
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params
  const product = await find(slug)
  if (!product && Object.hasOwn(publicDeposits, slug)) redirect(publicDeposits[slug])
  if (!product) notFound()

  const { name, description, moreDetails } = product
  const { price, details } = priceAndDetails(product)
  const sections = product.categories ?? []
  const chosen = [product.image, ...(product.gallery ?? []).map(({ image }) => image)]
  // The same picture may have been added more than once.
  const pictures = [
    ...new Map(chosen.flatMap((image) => loaded(image) ?? []).map((m) => [m.id, m])).values(),
  ]

  const payload = await getPayload({ config })
  const related = sections.length
    ? await payload.find({
        collection: 'products',
        where: { and: [inSection(...sections), { id: { not_equals: product.id } }] },
        sort: shopOrder,
        limit: 4,
        depth: 1,
      })
    : { docs: [] }

  return (
    <main className="shop">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> /{' '}
        {sections[0] ? (
          <Link href={`/product-category/${sections[0]}`}>{shopSections[sections[0]]}</Link>
        ) : (
          <Link href="/shop">Shop</Link>
        )}{' '}
        / {name}
      </nav>

      <div className="product">
        {pictures.length > 0 && <ProductPictures pictures={pictures} />}
        <div className="product-summary">
          <h1>{name}</h1>
          {price && <p className="price">{price}</p>}
          {description && <p className="product-text">{description}</p>}
          <Prose data={details} />
          <BuyForm product={product} />
          {sections.length > 0 && (
            <p className="product-sections">
              {sections.length === 1 ? 'Category: ' : 'Categories: '}
              {sections.map((section, i) => (
                <React.Fragment key={section}>
                  {i > 0 && ', '}
                  <Link href={`/product-category/${section}`}>{shopSections[section]}</Link>
                </React.Fragment>
              ))}
            </p>
          )}
        </div>
      </div>

      <Prose data={moreDetails} className="product-more" />

      {related.docs.length > 0 && (
        <section>
          <h2>Related products</h2>
          <ProductGrid products={related.docs} level="h3" />
        </section>
      )}
    </main>
  )
}
