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
import { day, showDay, todayInIreland } from '@/lib/orders'
import { left } from '@/lib/places'
import {
  addressOf,
  booking,
  comingSessions,
  inShop,
  missing,
  freeDays,
  fullyBooked,
  priceAndDetails,
  shopSections,
  takesCard,
} from '@/lib/shop'
import { stripeFor } from '@/lib/stripe'
import { freeIn, mostFor } from '@/lib/weeks'
import { workFor } from '@/lib/work'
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

  if (booking(product) === 'none') {
    return (
      <div className="order-note">
        <h2>When</h2>
        <ul>
          {comingSessions(product).map(({ id, date, time }) => (
            <li key={id}>
              {[showDay(day(date)!, { weekday: 'long', month: 'long' }), time]
                .filter(Boolean)
                .join(', ')}
            </li>
          ))}
        </ul>
        <p>No need to book, just come along.</p>
      </div>
    )
  }

  const payload = await getPayload({ config })
  if (takesCard(product) && !(await stripeFor(payload))) {
    return (
      <p className="order-note">
        This cannot be ordered online at the moment. Please{' '}
        <Link href="/contact">contact Lisa</Link>.
      </p>
    )
  }
  const today = todayInIreland()
  const [{ collection }, work] = await Promise.all([
    payload.findGlobal({ slug: 'shop-settings' }),
    workFor(payload),
  ])
  const dates = await Promise.all(
    product.sells === 'class'
      ? comingSessions(product, today).map(async ({ id, date, time }) => ({
          id: id!,
          date: day(date)!,
          time,
          left: await left(payload, product, id!),
        }))
      : [],
  )
  const full = dates.length > 0 && dates.every((date) => date.left !== null && date.left < 1)
  if (full || fullyBooked(product, work, today)) {
    return <p className="order-note order-sold-out">Fully booked</p>
  }
  const days = {
    collect: freeDays(product, work, today, 'collect'),
    deliver: freeDays(product, work, today, 'deliver'),
  }
  // How many of it each day has time for, where that is limited.
  const most = Object.fromEntries(
    [...days.collect, ...days.deliver].flatMap((date) => {
      const number = mostFor(product.hours, freeIn(work, date))
      return number === null ? [] : [[date, number]]
    }),
  )
  // Only what the page needs goes to the browser.
  const {
    id,
    sells,
    when,
    price,
    deposit,
    delivery,
    ways,
    choices,
    weekdays,
    amounts,
    booking: way,
  } = product
  return (
    <OrderForm
      product={{
        id,
        sells,
        when,
        price,
        deposit,
        delivery,
        ways,
        choices,
        weekdays,
        amounts,
        booking: way,
      }}
      days={days}
      most={most}
      dates={dates}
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
  const [{ address }, work] = await Promise.all([
    payload.findGlobal({ slug: 'footer' }),
    workFor(payload),
  ])
  const near = sections.length
    ? await shopSections(payload, work, { id: { in: sections.map(({ id }) => id) } })
    : []
  const related = [
    ...new Map(near.flatMap((section) => section.products).map((p) => [p.id, p])).values(),
  ]
    .filter((other) => other.id !== product.id)
    .slice(0, 4)

  return (
    <main className="shop">
      {productFacts(
        product,
        loaded(product.image),
        address,
        undefined,
        fullyBooked(product, work),
      ).map((facts, i) => (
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
          {price && <p className="price">{price}</p>}
          {product.sells === 'class' && product.place && <p>At {product.place}</p>}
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
