import fs from 'fs'
import path from 'path'
import type { Payload } from 'payload'

import { slugOf } from '../collections/ShopSections'
import { contentDir, seedDocuments, seedSections, withUploads } from '../seed/documents'

type Node = { type: string; text?: string; children?: Node[] }
const textOf = (node: Node): string =>
  (node.text ?? '') + (node.children ?? []).map(textOf).join('')

/** The description without the price at its start, and the questions at its end. */
export function withoutAsked<T>(details: T): T {
  const children = (details as { root?: Node } | null)?.root?.children
  if (!children) return details
  let kept = /^€[\d.,\s–€-]+$/.test(textOf(children[0]).trim()) ? children.slice(1) : children
  const at = kept.findIndex((node) => textOf(node).trim() === 'Details needed with your order')
  if (at >= 0) kept = [...kept.slice(0, at), ...kept.slice(at + 2)]
  return { ...details, root: { ...(details as { root: Node }).root, children: kept } } as T
}

/** What a product needs to be ordered, from the site's own copy. Its words stay as they are. */
const newFields = [
  ...['sells', 'sections', 'price', 'deposit', 'priceWords', 'askLink', 'askLabel'],
  ...['when', 'notice', 'weekdays', 'days', 'delivery', 'choices', 'amounts'],
]

/** The gift card was something to ask about, until it could be bought. */
export async function completeGiftCard(payload: Payload) {
  const file = path.join(contentDir, 'products', 'digital-gift-card.json')
  const { sells, amounts, details } = JSON.parse(fs.readFileSync(file, 'utf8'))
  const { docs } = await payload.find({
    collection: 'products',
    where: { seedKey: { equals: 'digital-gift-card' }, sells: { equals: 'ask' } },
    depth: 0,
  })
  for (const { id, amounts: chosen, details: own } of docs) {
    if (chosen?.length) continue
    // Only the words that were never changed.
    const old = JSON.stringify(own ?? '').includes('Delivered straight to their inbox')
    const data = { sells, amounts, ...(old && { details }) }
    await payload.update({ collection: 'products', id, data })
    console.log('The gift card can be bought in the shop now')
  }
}

/** Products from before the shop had kinds, sections of its own and questions. */
export async function completeOldProducts(payload: Payload, old: number[]) {
  if (!old.length) return
  await seedSections(payload, path.join(contentDir, 'sections'))
  const sections = await payload.find({ collection: 'shop-sections', pagination: false, depth: 0 })
  const bySlug = new Map(sections.docs.map(({ slug, id }) => [slug, id]))
  const names: Record<string, string> = { products: 'cakes-and-cupcakes' }

  for (const id of old) {
    const product = await payload.findByID({ collection: 'products', id, depth: 0 })
    const file = path.join(
      contentDir,
      'products',
      `${slugOf(product.seedKey || product.slug || 'none')}.json`,
    )
    let data: Record<string, unknown>
    if (fs.existsSync(file)) {
      const copy = JSON.parse(fs.readFileSync(file, 'utf8'))
      const wanted = Object.fromEntries(
        newFields.filter((name) => name in copy).map((name) => [name, copy[name]]),
      )
      data = {
        ...((await withUploads(payload, wanted)) as object),
        // A price that was typed is the owner's own.
        ...(typeof product.price === 'number' && { price: product.price }),
        // It was named after its deposit, the only part that could be paid.
        ...(product.name === `${copy.name} Booking Deposit` && { name: copy.name }),
        details: withoutAsked(product.details),
      }
    } else {
      const found = (product.categories ?? []).flatMap(
        (name) => bySlug.get(names[name] ?? name) ?? [],
      )
      data = { sells: 'item', when: 'none', sections: found }
    }
    await payload.update({ collection: 'products', id, data })
  }
  // The new ones: custom cakes, parties and private classes, to ask about.
  await seedDocuments(payload, contentDir, ['products'])
  console.log(`Brought ${old.length} products up to date for the new shop`)
}
