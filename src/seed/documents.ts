import fs from 'fs'
import path from 'path'
import type { CollectionSlug, Payload } from 'payload'
import { fileURLToPath } from 'url'

import { imageDir, upload } from './upload'

export { imageDir }

/** One JSON file per document, in a folder named after its collection. */
export const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'content')

/**
 * A copy of the value with every `{ file, alt }` replaced by the id of the uploaded picture, and
 * every `{ formKey }` by the id of that form.
 */
export async function withUploads(payload: Payload, value: unknown): Promise<unknown> {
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
  if ('formKey' in value) {
    const where = { seedKey: { equals: value.formKey } }
    const [form] = (await payload.find({ collection: 'forms', where, limit: 1, depth: 0 })).docs
    if (!form) throw new Error(`There is no form "${String(value.formKey)}"`)
    return form.id
  }
  if ('sectionKey' in value) {
    const where = { seedKey: { equals: value.sectionKey } }
    const { docs } = await payload.find({ collection: 'shop-sections', where, limit: 1, depth: 0 })
    if (!docs[0]) throw new Error(`There is no shop section "${String(value.sectionKey)}"`)
    return docs[0].id
  }
  const entries: [string, unknown][] = []
  for (const [key, item] of Object.entries(value)) {
    entries.push([key, await withUploads(payload, item)])
  }
  return Object.fromEntries(entries)
}

/** Adds the forms that are not there yet. Pages link to them, so they come first. */
export const seedForms = (payload: Payload, folder: string) => seedPlain(payload, 'forms', folder)

/** The sections of the shop, which products are put in. */
export const seedSections = (payload: Payload, folder: string) =>
  seedPlain(payload, 'shop-sections', folder)

async function seedPlain(payload: Payload, collection: 'forms' | 'shop-sections', folder: string) {
  let created = 0
  if (!fs.existsSync(folder)) return created
  for (const name of fs.readdirSync(folder).sort()) {
    if (!name.endsWith('.json')) continue
    const key = path.parse(name).name
    const where = { seedKey: { equals: key } }
    if ((await payload.count({ collection, where })).totalDocs) continue
    const data = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))
    await payload.create({ collection, data: { ...data, seedKey: key } })
    created++
  }
  return created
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

/** Adds the forms, pages, posts and products that are not there yet. Returns how many were added. */
export async function seedDocuments(
  payload: Payload,
  dir = contentDir,
  kinds: readonly ('pages' | 'posts' | 'products')[] = ['pages', 'posts', 'products'],
) {
  const created = { forms: 0, sections: 0, pages: 0, posts: 0, products: 0 }
  created.forms = await seedForms(payload, path.join(dir, 'forms'))
  created.sections = await seedSections(payload, path.join(dir, 'sections'))

  for (const collection of kinds) {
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
