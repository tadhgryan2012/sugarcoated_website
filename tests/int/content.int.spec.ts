import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { seedGlobals } from '@/seed/seed'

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

// Every field the seed writes, blanked.
const emptyHeader = {
  phone: null,
  social: { facebook: null, instagram: null, login: null, school: null },
  menu: [],
}
const emptyFooter = { blocks: [], quickLinks: [], email: null, address: null }
const emptyHome = {
  intro: {
    headingTop: null,
    headingBottom: null,
    body: null,
    buttonLabel: null,
    buttonHref: null,
    image: null,
  },
  cards: [],
  testimonials: [],
}

async function emptyGlobals() {
  await payload.updateGlobal({ slug: 'header', data: emptyHeader })
  await payload.updateGlobal({ slug: 'footer', data: emptyFooter })
  await payload.updateGlobal({ slug: 'home-page', data: emptyHome })
}

describe('Seed', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await emptyGlobals()
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
  })

  // Uploads share the ./media folder with development, so remove them again.
  afterAll(async () => {
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
  })

  it('seed fills empty globals', async () => {
    await expect(seedGlobals(payload)).resolves.toEqual({ header: true, footer: true, home: true })

    const home = await payload.findGlobal({ slug: 'home-page' })
    expect(home.cards).toHaveLength(3)
    // The order of the slides on the live page.
    expect(home.testimonials?.map((t) => t.name)).toEqual([
      'Michelle',
      'Jennifer',
      'Derek',
      'Sarah',
      'Bernie',
      'Gemma',
    ])
    expect(home.intro?.image).toBeTruthy()
    // One paragraph, as on the live page; the page shows any line break that is stored.
    expect(home.intro?.body).not.toContain('\n')
    expect(home.intro?.body).toContain('visually stunning. All cakes are baked')
    for (const card of home.cards ?? []) expect(card.image).toBeTruthy()
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })

  it('seed never overwrites', async () => {
    const { testimonials } = await payload.findGlobal({ slug: 'home-page' })
    testimonials![0].quote = 'Edited by the owner'
    await payload.updateGlobal({ slug: 'home-page', data: { testimonials } })

    await expect(seedGlobals(payload)).resolves.toEqual({
      header: false,
      footer: false,
      home: false,
    })

    const home = await payload.findGlobal({ slug: 'home-page' })
    expect(home.testimonials?.[0].quote).toBe('Edited by the owner')
    expect(home.testimonials).toHaveLength(6)
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })

  it('refilling an emptied home page reuses the uploaded images', async () => {
    await payload.updateGlobal({
      slug: 'home-page',
      data: emptyHome,
    })

    await expect(seedGlobals(payload)).resolves.toEqual({
      header: false,
      footer: false,
      home: true,
    })
    expect((await payload.count({ collection: 'media' })).totalDocs).toBe(4)
  })

  it('a single edited field counts as content', async () => {
    await emptyGlobals()
    await payload.updateGlobal({ slug: 'header', data: { phone: '000 0000000' } })
    await payload.updateGlobal({
      slug: 'home-page',
      data: { testimonials: [{ name: 'Owner', quote: 'Added by the owner' }] },
    })

    await expect(seedGlobals(payload)).resolves.toEqual({
      header: false,
      footer: true,
      home: false,
    })

    const header = await payload.findGlobal({ slug: 'header' })
    expect(header.phone).toBe('000 0000000')
    expect(header.menu).toHaveLength(0)
    const home = await payload.findGlobal({ slug: 'home-page' })
    expect(home.testimonials).toHaveLength(1)
    expect(home.testimonials?.[0].quote).toBe('Added by the owner')
    expect(home.cards).toHaveLength(0)
  })
})
