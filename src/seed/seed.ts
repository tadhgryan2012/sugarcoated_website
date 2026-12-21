import path from 'path'
import type { Payload } from 'payload'
import { fileURLToPath } from 'url'

import { cards, footer, header, intro, testimonials, type SeedImage } from './content'

const imageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'images')

async function upload(payload: Payload, { file, alt }: SeedImage) {
  // Matched on alt, because Payload renames a file when the name is already taken.
  const { docs } = await payload.find({
    collection: 'media',
    where: { alt: { equals: alt } },
    limit: 1,
  })
  if (docs[0]) return docs[0].id
  const media = await payload.create({
    collection: 'media',
    data: { alt },
    filePath: path.join(imageDir, file),
  })
  return media.id
}

const isEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined || value === '') return true
  if (typeof value !== 'object') return false
  return Object.values(value).every(isEmpty)
}

/** True when none of the fields the seed would write has a value. */
const isBlank = <T extends object>(current: T, fields: object) =>
  Object.keys(fields).every((key) => isEmpty(current[key as keyof T]))

/** Fills each empty global with the current site content. True means it was written. */
export async function seed(payload: Payload) {
  const written = { header: false, footer: false, home: false }

  if (isBlank(await payload.findGlobal({ slug: 'header' }), header)) {
    await payload.updateGlobal({ slug: 'header', data: header })
    written.header = true
  }

  if (isBlank(await payload.findGlobal({ slug: 'footer' }), footer)) {
    await payload.updateGlobal({ slug: 'footer', data: footer })
    written.footer = true
  }

  const home = await payload.findGlobal({ slug: 'home-page' })
  if (isBlank(home, { intro, cards, testimonials })) {
    const introImage = await upload(payload, intro.image)
    const seededCards = []
    // One at a time: parallel uploads can collide on file names.
    for (const card of cards) {
      seededCards.push({ ...card, image: await upload(payload, card.image) })
    }
    await payload.updateGlobal({
      slug: 'home-page',
      data: { intro: { ...intro, image: introImage }, cards: seededCards, testimonials },
    })
    written.home = true
  }

  return written
}
