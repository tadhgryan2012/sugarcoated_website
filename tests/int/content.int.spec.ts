import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { seedGlobals } from '@/seed/seed'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload

const slugs = ['header', 'footer'] as const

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
async function emptyGlobals() {
  await payload.updateGlobal({ slug: 'header', data: emptyHeader })
  await payload.updateGlobal({ slug: 'footer', data: emptyFooter })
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
    await expect(seedGlobals(payload)).resolves.toEqual({ header: true, footer: true })
    expect((await payload.findGlobal({ slug: 'footer' })).quickLinks).not.toHaveLength(0)
  })

  it('seed never overwrites, and a single edited field counts as content', async () => {
    await emptyGlobals()
    await payload.updateGlobal({ slug: 'header', data: { phone: '000 0000000' } })

    await expect(seedGlobals(payload)).resolves.toEqual({ header: false, footer: true })

    const header = await payload.findGlobal({ slug: 'header' })
    expect(header.phone).toBe('000 0000000')
    expect(header.menu).toHaveLength(0)
  })
})
