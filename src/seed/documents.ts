import fs from 'fs'
import path from 'path'
import type { CollectionSlug, Payload } from 'payload'
import { fileURLToPath } from 'url'

import { imageDir, upload } from './upload'

export { imageDir }

/** One JSON file per document, in a folder named after its collection. */
export const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'content')

/** A copy of the value with every `{ file, alt }` replaced by the id of the uploaded picture. */
async function withUploads(payload: Payload, value: unknown): Promise<unknown> {
  // One at a time: parallel uploads can collide on file names.
  if (Array.isArray(value)) {
    const items = []
    for (const item of value) items.push(await withUploads(payload, item))
    return items
  }
  if (value === null || typeof value !== 'object') return value
  if ('file' in value && 'alt' in value) {
    return upload(payload, { file: String(value.file), alt: String(value.alt) })
  }
  const entries: [string, unknown][] = []
  for (const [key, item] of Object.entries(value)) {
    entries.push([key, await withUploads(payload, item)])
  }
  return Object.fromEntries(entries)
}

/** Whether the document was seeded before, or its address is in use, even only in a draft. */
async function exists(payload: Payload, collection: CollectionSlug, slug: string) {
  const seeded = await payload.count({ collection, where: { seedKey: { equals: slug } } })
  if (seeded.totalDocs) return true

  // Pages and posts share the top level of the site.
  const shared: CollectionSlug[] = collection === 'products' ? ['products'] : ['pages', 'posts']
  for (const other of shared) {
    for (const draft of [false, true]) {
      const { totalDocs } = await payload.find({
        collection: other,
        where: { slug: { equals: slug } },
        draft,
        depth: 0,
        limit: 1,
      })
      if (totalDocs) return true
    }
  }
  return false
}

/** Adds the pages, posts and products that are not there yet. Returns how many were added. */
export async function seedDocuments(payload: Payload, dir = contentDir) {
  const created = { pages: 0, posts: 0, products: 0 }

  for (const collection of ['pages', 'posts', 'products'] as const) {
    const folder = path.join(dir, collection)
    if (!fs.existsSync(folder)) continue

    for (const name of fs.readdirSync(folder).sort()) {
      if (!name.endsWith('.json')) continue
      const document = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))
      if (await exists(payload, collection, document.slug)) continue

      const data = (await withUploads(payload, document)) as object
      await payload.create({
        collection,
        data: {
          ...data,
          seedKey: document.slug,
          // Products have no drafts.
          ...(collection === 'products' ? {} : { _status: 'published' }),
        } as never,
      })
      created[collection]++
    }
  }

  return created
}
