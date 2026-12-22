import type { Where } from 'payload'

import type { Product } from '@/payload-types'

/** The sections of the shop: the last part of their address, and their name. */
export const shopSections = {
  'booking-links': 'Booking Links',
  workshops: 'Workshops',
  products: 'Products',
  downloads: 'Downloads',
  'gift-card': 'Gift Card',
}

export type ShopSection = keyof typeof shopSections

export const isShopSection = (value: string): value is ShopSection =>
  Object.hasOwn(shopSections, value)

/** Chosen places first, then the newest. */
export const shopOrder = ['position', '-createdAt']

export const inSection = (...sections: ShopSection[]): Where => ({ categories: { in: sections } })

type Node = { type: string; text?: string; children?: Node[] }

const textOf = (node: Node): string =>
  (node.text ?? '') + (node.children ?? []).map(textOf).join('')

const euro = '€\\s?\\d[\\d.,]*'
const priceLine = new RegExp(`^${euro}(\\s*[–-]\\s*${euro})?$`)

/**
 * The price to show, and the full description without it. The price is the price field or, for
 * something shown but not sold here, a first line such as "€20.00 – €200.00".
 */
export function priceAndDetails({ price, details }: Pick<Product, 'price' | 'details'>) {
  const [first, ...rest] = (details?.root.children ?? []) as Node[]
  const line = first ? textOf(first).trim() : ''
  const written = priceLine.test(line)
  return {
    price: typeof price === 'number' ? `€${price.toFixed(2)}` : written ? line : undefined,
    details:
      written && details
        ? ({ ...details, root: { ...details.root, children: rest } } as Product['details'])
        : details,
  }
}
