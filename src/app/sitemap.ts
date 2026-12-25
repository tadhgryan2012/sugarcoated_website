import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'

import { addressOf, inShop } from '@/lib/shop'
import { shopSections } from '@/lib/shopSections'
import { siteAddress } from '@/lib/stripe'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

/** Every address that search engines should know, as the site is at this moment. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config })
  const all = { pagination: false, depth: 0 } as const
  const where = { _status: { equals: 'published' }, hideFromSearch: { not_equals: true } }
  const [pages, posts, products, sections] = await Promise.all([
    payload.find({ collection: 'pages', where, ...all }),
    payload.find({ collection: 'posts', where, ...all }),
    payload.find({
      collection: 'products',
      where: { hideFromSearch: { not_equals: true } },
      ...all,
    }),
    shopSections(payload),
  ])
  const at = (path: string, lastModified?: string) => ({
    url: `${siteAddress()}${path}`,
    ...(lastModified && { lastModified }),
  })
  return [
    ...pages.docs.map(({ slug, updatedAt }) => at(slug === 'home' ? '/' : `/${slug}`, updatedAt)),
    at(
      '/blog',
      posts.docs
        .map(({ updatedAt }) => updatedAt)
        .sort()
        .at(-1),
    ),
    ...posts.docs.map(({ slug, updatedAt }) => at(`/${slug}`, updatedAt)),
    at('/shop'),
    ...sections.filter(({ slug }) => slug).map(({ slug }) => at(`/product-category/${slug}`)),
    ...products.docs
      .filter((product) => inShop(product))
      .map((product) => at(addressOf(product), product.updatedAt)),
  ]
}
