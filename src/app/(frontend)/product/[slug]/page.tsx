import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getPayload, type Where } from 'payload'
import React, { cache } from 'react'

import { loaded } from '@/components/blocks/Picture'
import { Prose } from '@/components/blocks/Prose'
import { JsonLd } from '@/components/JsonLd'
import { OrderForm } from '@/components/OrderForm'
import { ProductGrid } from '@/components/ProductGrid'
import { ProductPictures } from '@/components/ProductPictures'
import { productFacts } from '@/lib/facts'
import { day, todayInIreland } from '@/lib/orders'
import { left } from '@/lib/places'
import {
  addressOf,
  comingSessions,
  inShop,
  missing,
  openDays,
  priceAndDetails,
  shopSections,
} from '@/lib/shop'
import { stripeFor } from '@/lib/stripe'
import config from '@/payload.config'
import type { Product, ShopSection } from '@/payload-types'
import { publicDeposits } from '@/upgrade/orders'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; preview?: boolean }

/** By its address or, for one without, by its number. */
const find = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  const get = async (where: Where) =>
    (await payload.find({ collection: 'products', where, limit: 1 })).docs[0]
  return (
    (await get({ slug: { equals: slug } })) ??
    (/^\d{1,9}$/.test(slug) ? await get({ id: { equals: Number(slug) } }) : undefined)
  )
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await find((await params).slug)
  if (!product || !inShop(product)) return { title: 'Page not found' }

  const shared = loaded(product.image)?.url
  return {
    title: product.name,
    alternates: { canonical: addressOf(product) },
    ...(product.hideFromSearch && { robots: { index: false } }),
    ...(product.description && { description: product.description }),
    ...(shared && { openGraph: { title: product.name, images: [shared] } }),
  }
}

/** The way to order it, or why it cannot be. */
async function Buying({ product }: { product: Product }) {
  if (product.sells === 'ask') {
    return product.askLink ? (
      <Link className="shop-button" href={product.askLink}>
        {product.askLabel || 'Ask about this'}
      </Link>
    ) : null
  }
  if (missing(product)) return null

  const payload = await getPayload({ config })
  if (!(await stripeFor(payload))) {
    return (
      <p className="order-note">
        This cannot be ordered online at the moment. Please{' '}
        <Link href="/contact">contact Lisa</Link>.
      </p>
    )
  }
  const today = todayInIreland()
  const { closed, collection } = await payload.findGlobal({ slug: 'shop-settings' })
  const dates = await Promise.all(
    product.sells === 'class'
      ? comingSessions(product, today).map(async ({ id, date, time }) => ({
          id: id!,
          date: day(date)!,
          time,
          left: Math.max(0, (await left(payload, product, id!)) ?? 0),
        }))
      : [],
  )
  const still = product.sells === 'class' ? null : await left(payload, product)
  if ((still !== null && still < 1) || (dates.length && dates.every((date) => !date.left))) {
    return <p className="order-note order-sold-out">{dates.length ? 'Fully booked' : 'Sold out'}</p>
  }
  // Only what the page needs goes to the browser.
  const { id, sells, when, price, deposit, delivery, choices, weekdays, amounts } = product
  return (
    <OrderForm
      product={{ id, sells, when, price, deposit, delivery, choices, weekdays, amounts }}
      days={{
        collect: openDays(product, closed ?? [], today, 'collect'),
        deliver: openDays(product, closed ?? [], today, 'deliver'),
      }}
      dates={dates}
      left={still}
      collection={collection}
    />
  )
}

export default async function ProductPage({ params, preview }: Props) {
  const { slug } = await params
  const product = await find(slug)
  if (!product && Object.hasOwn(publicDeposits, slug)) redirect(publicDeposits[slug])
  if (!product || !(preview || inShop(product))) notFound()

  const { name, description, moreDetails } = product
  const { price, details } = priceAndDetails(product)
  const sections = (product.sections ?? []).filter(
    (section): section is ShopSection => typeof section === 'object',
  )
  const chosen = [product.image, ...(product.gallery ?? []).map(({ image }) => image)]
  // The same picture may have been added more than once.
  const pictures = [
    ...new Map(chosen.flatMap((image) => loaded(image) ?? []).map((m) => [m.id, m])).values(),
  ]

  const payload = await getPayload({ config })
  const { address } = await payload.findGlobal({ slug: 'footer' })
  const near = sections.length
    ? await shopSections(payload, { id: { in: sections.map(({ id }) => id) } })
    : []
  const related = [
    ...new Map(near.flatMap((section) => section.products).map((p) => [p.id, p])).values(),
  ]
    .filter((other) => other.id !== product.id)
    .slice(0, 4)

  return (
    <main className="shop">
      {productFacts(product, loaded(product.image), address).map((facts, i) => (
        <JsonLd key={i} data={facts} />
      ))}
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/shop">Shop</Link> /{' '}
        {sections[0] && (
          <>
            <Link href={`/product-category/${sections[0].slug}`}>{sections[0].title}</Link> /{' '}
          </>
        )}
        {name}
      </nav>

      <div className="product">
        {pictures.length > 0 && <ProductPictures pictures={pictures} />}
        <div className="product-summary">
          <h1>{name}</h1>
          {price && (
            <p className="price">
              {price}
              {product.sells === 'class' && ' each'}
            </p>
          )}
          {description && <p className="product-text">{description}</p>}
          <Prose data={details} />
          <Buying product={product} />
        </div>
      </div>

      <Prose data={moreDetails} className="product-more" />

      {related.length > 0 && (
        <section>
          <h2>Related products</h2>
          <ProductGrid products={related} level="h3" />
        </section>
      )}
    </main>
  )
}
