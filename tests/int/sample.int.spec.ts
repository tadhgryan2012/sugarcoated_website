// @vitest-environment node
import { getPayload } from 'payload'
import { expect, it } from 'vitest'

import { seedTypes } from '@/lib/productTypes'
import config from '@/payload.config'
import { addSample, removeSample } from '@/sample/sample'

it('adds things to look at, and takes away those and nothing else', async () => {
  const payload = await getPayload({ config: await config })
  await seedTypes(payload)
  const all = [
    'customers',
    'orders',
    'payments',
    'products',
    'gift-cards',
    'discounts',
    'newsletters',
    'tags',
  ] as const
  const count = () =>
    Promise.all(
      [...all, 'form-entries' as const].map(
        async (collection) => (await payload.count({ collection })).totalDocs,
      ),
    )
  const own = await payload.create({
    collection: 'customers',
    data: { name: 'Real', email: 'real@example.ie' },
  })
  const order = await payload.create({
    collection: 'orders',
    data: { title: 'Sample tasting box', customer: own.id, price: 5 },
  })
  await payload.create({
    collection: 'products',
    data: { name: 'A sample box', slug: 'tasting-sample-box' } as never,
  })
  const before = await count()
  await addSample(payload)
  const first = await count()
  expect(first.every((n, i) => n > before[i])).toBe(true)
  // Again starts over, with fresh dates.
  await addSample(payload)
  expect(await count()).toEqual(first)
  await removeSample(payload)
  expect(await count()).toEqual(before)

  await payload.delete({ collection: 'orders', id: order.id })
  await payload.delete({ collection: 'customers', id: own.id })
  await payload.delete({
    collection: 'products',
    where: { slug: { equals: 'tasting-sample-box' } },
  })
}, 40_000)
