import type { Payload } from 'payload'

import { cards, footer, header, intro, testimonials } from './content'
import { seedDocuments } from './documents'
import { upload } from './upload'

const isEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined || value === '') return true
  if (typeof value !== 'object') return false
  return Object.values(value).every(isEmpty)
}

/** True when none of the fields the seed would write has a value. */
const isBlank = <T extends object>(current: T, fields: object) =>
  Object.keys(fields).every((key) => isEmpty(current[key as keyof T]))

/** Fills each empty global with the current site content. True means it was written. */
export async function seedGlobals(payload: Payload) {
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

/** Fills empty globals, then adds the pages, posts and products that are not there yet. */
export async function seed(payload: Payload) {
  return { ...(await seedGlobals(payload)), ...(await seedDocuments(payload)) }
}
