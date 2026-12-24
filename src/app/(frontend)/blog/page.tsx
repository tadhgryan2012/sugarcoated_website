import type { Metadata } from 'next'
import { getPayload } from 'payload'
import React from 'react'

import { PostList } from '@/components/PostList'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Blog', alternates: { canonical: '/blog' } }

export default async function Blog() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts',
    where: { category: { equals: 'blog' }, _status: { equals: 'published' } },
    sort: '-date',
    pagination: false,
    depth: 0,
  })

  return (
    <main className="blog">
      <h1>Blog</h1>
      <PostList posts={docs} />
    </main>
  )
}
