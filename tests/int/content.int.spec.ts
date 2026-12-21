import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { describe, it, beforeAll, expect } from 'vitest'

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
