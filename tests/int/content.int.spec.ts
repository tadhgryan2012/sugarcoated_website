import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { seed } from '@/seed/seed'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload

const slugs = ['header', 'footer', 'home-page'] as const

describe('Content model', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('globals are publicly readable', async () => {
    for (const slug of slugs) {
      await expect(payload.findGlobal({ slug, overrideAccess: false })).resolves.toBeDefined()
    }
  })

  it('anonymous cannot update', async () => {
    await expect(
      payload.updateGlobal({ slug: 'header', data: { phone: 'x' }, overrideAccess: false }),
    ).rejects.toThrow('You are not allowed to perform this action.')
  })
})

describe('Seed', () => {
  beforeAll(async () => {
    // This empties content and media, so refuse to run against a real database.
    if (!process.env.DATABASE_URL?.endsWith('_test')) {
      throw new Error('Set DATABASE_URL to a database whose name ends in _test')
    }
    payload = await getPayload({ config: await config })
    await payload.updateGlobal({ slug: 'header', data: { phone: null, social: {}, menu: [] } })
    await payload.updateGlobal({
      slug: 'footer',
      data: { blocks: [], quickLinks: [], email: null, address: null },
    })
    await payload.updateGlobal({
      slug: 'home-page',
      data: {
        intro: { headingTop: null, headingBottom: null, body: null, image: null },
        cards: [],
        testimonials: [],
      },
    })
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
  })

  // Uploads share the ./media folder with development, so remove them again.
  afterAll(async () => {
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
  })

  it('seed fills empty globals', async () => {
    await expect(seed(payload)).resolves.toEqual({ header: true, footer: true, home: true })

    const home = await payload.findGlobal({ slug: 'home-page' })
    expect(home.cards).toHaveLength(3)
    expect(home.testimonials).toHaveLength(6)
    expect(home.intro?.image).toBeTruthy()
    for (const card of home.cards ?? []) expect(card.image).toBeTruthy()
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })

  it('seed never overwrites', async () => {
    const { testimonials } = await payload.findGlobal({ slug: 'home-page' })
    testimonials![0].quote = 'Edited by the owner'
    await payload.updateGlobal({ slug: 'home-page', data: { testimonials } })

    await expect(seed(payload)).resolves.toEqual({ header: false, footer: false, home: false })

    const home = await payload.findGlobal({ slug: 'home-page' })
    expect(home.testimonials?.[0].quote).toBe('Edited by the owner')
    expect(home.testimonials).toHaveLength(6)
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })

  it('refilling an emptied home page reuses the uploaded images', async () => {
    await payload.updateGlobal({
      slug: 'home-page',
      data: { intro: { headingTop: null, headingBottom: null }, cards: [] },
    })

    await expect(seed(payload)).resolves.toEqual({ header: false, footer: false, home: true })
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })
})
