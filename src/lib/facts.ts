import type { Footer, Header, Media, Product } from '@/payload-types'

import { day, todayInIreland } from './orders'
import { addressOf, comingSessions, missing } from './shop'
import { siteAddress } from './stripe'

const name = 'Sugarcoated by Lisa'
const full = (path: string) => new URL(path, siteAddress()).href

/** The business itself, which is what lets it show on the map for people nearby. */
export function businessFacts(header: Header, footer: Footer) {
  const { facebook, instagram } = header.social ?? {}
  return {
    '@type': 'Bakery',
    name,
    url: full('/'),
    logo: full('/logo.png'),
    image: full('/logo.png'),
    telephone: header.phone || undefined,
    email: footer.email || undefined,
    address: footer.address || undefined,
    sameAs: [facebook, instagram].filter(Boolean),
  }
}

/** A product with its price, or each coming date of a class as an event. */
export function productFacts(
  product: Product,
  image: Media | null,
  place?: string | null,
  today = todayInIreland(),
  soldOut = false,
): object[] {
  if (product.sells === 'ask' || missing(product, today)) return []
  const url = full(addressOf(product))
  const about = {
    name: product.name,
    description: product.description || undefined,
    image: image?.url ? full(image.url) : undefined,
  }
  const amounts = product.amounts ?? []
  const offer = {
    url,
    priceCurrency: 'EUR',
    ...(product.sells === 'gift'
      ? {
          '@type': 'AggregateOffer',
          lowPrice: Math.min(...amounts).toFixed(2),
          highPrice: Math.max(...amounts).toFixed(2),
          offerCount: amounts.length,
        }
      : { '@type': 'Offer', price: (product.price ?? 0).toFixed(2) }),
  }
  if (product.sells === 'class') {
    return comingSessions(product, today).map(({ date }) => ({
      '@type': 'Event',
      ...about,
      startDate: day(date),
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      location: product.place
        ? { '@type': 'Place', name: product.place, address: product.place }
        : { '@type': 'Place', name, address: place || 'Ardfinnan, Co. Tipperary' },
      organizer: { '@type': 'Organization', name, url: full('/') },
      offers: typeof product.price === 'number' ? offer : undefined,
    }))
  }
  const availability = `https://schema.org/${soldOut ? 'SoldOut' : 'InStock'}`
  return [{ '@type': 'Product', ...about, offers: { ...offer, availability } }]
}
