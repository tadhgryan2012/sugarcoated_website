import type { Metadata } from 'next'
import { getPayload } from 'payload'
import React, { cache } from 'react'

import { PageContent } from '@/components/Content'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

/** The published page with the address "home". */
const find = cache(async () => {
  const payload = await getPayload({ config })
  const where = { slug: { equals: 'home' }, _status: { equals: 'published' } }
  return (await payload.find({ collection: 'pages', where, limit: 1 })).docs[0]
})

export async function generateMetadata(): Promise<Metadata> {
  const page = await find()
  return {
    ...(page?.hideFromSearch && { robots: { index: false } }),
    // Without a summary the site's own title and description stay.
    ...(page?.description && { description: page.description }),
  }
}

export default async function Home() {
  const page = await find()
  return page ? <PageContent page={page} /> : <main />
}
