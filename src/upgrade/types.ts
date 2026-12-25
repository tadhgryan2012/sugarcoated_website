import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { firstType, keyFor, seedTypes, typeByKey, type TypeKey } from '../lib/productTypes'
import { waysOf } from '../lib/shop'

/** The kinds of order that were fixed, with the deposit each asked and when the rest was due. */
const oldKinds: {
  kind: string
  key?: TypeKey
  booked?: boolean
  deposit: number
  days?: number
}[] = [
  { kind: 'cake', key: 'cake', deposit: 25 },
  { kind: 'wedding', key: 'wedding', deposit: 100, days: 14 },
  { kind: 'party', key: 'party', deposit: 50 },
  { kind: 'class', key: 'class', booked: true, deposit: 100 },
  { kind: 'class', key: 'private', booked: false, deposit: 100 },
  { kind: 'product', key: 'shop', deposit: 0 },
  { kind: 'other', deposit: 0 },
]

/** Orders, tags and products from before there were types of product. */
export async function completeTypes(payload: Payload) {
  await seedTypes(payload)
  const { drizzle } = payload.db as any

  // Straight in the database: nothing about an order that was made may change, or be sent.
  for (const { kind, key, booked, deposit, days } of oldKinds) {
    const type = key ? ((await typeByKey(payload, key))?.id ?? null) : null
    const only =
      booked === undefined
        ? sql``
        : booked
          ? sql` and session is not null`
          : sql` and session is null`
    await drizzle.execute(
      sql`update orders set type_id = ${type}, usual_deposit = ${deposit},
            balance_before = ${days ?? null}, kind = null
          where kind = ${kind}${only}`,
    )
  }

  const tags = await payload.find({
    collection: 'tags',
    where: { adds: { exists: true } },
    pagination: false,
    depth: 0,
  })
  for (const { id, adds } of tags.docs) {
    // Someone whose tag was taken away does not get it back.
    await payload.update({ collection: 'tags', id, data: { adds }, context: { quiet: true } })
  }

  // Last, because "make" runs this again for as long as there are any.
  const products = await payload.find({
    collection: 'products',
    where: { type: { exists: false } },
    pagination: false,
    depth: 0,
  })
  for (const product of products.docs) {
    const type = (await typeByKey(payload, keyFor(product))) ?? (await firstType(payload))
    await payload.update({
      collection: 'products',
      id: product.id,
      data: {
        type: type?.id,
        ordering: product.sells === 'ask' ? 'ask' : 'website',
        ways: waysOf(product),
      },
    })
  }
  if (products.docs.length) console.log(`Gave ${products.docs.length} products a type`)
}
