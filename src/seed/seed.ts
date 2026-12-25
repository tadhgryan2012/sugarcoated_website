import { seedTypes } from '../lib/productTypes'
import { startingTags } from '../lib/tags'
import type { Payload } from 'payload'

import { footer, header } from './content'
import { seedDocuments } from './documents'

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
  const written = { header: false, footer: false }

  if (isBlank(await payload.findGlobal({ slug: 'header' }), header)) {
    await payload.updateGlobal({ slug: 'header', data: header })
    written.header = true
  }

  if (isBlank(await payload.findGlobal({ slug: 'footer' }), footer)) {
    await payload.updateGlobal({ slug: 'footer', data: footer })
    written.footer = true
  }

  return written
}

/** Fills empty globals, then adds the pages, posts and products that are not there yet. */
export async function seed(payload: Payload) {
  const types = await seedTypes(payload)
  const tags = await startingTags(payload)
  return { ...(await seedGlobals(payload)), ...(await seedDocuments(payload)), types, tags }
}
