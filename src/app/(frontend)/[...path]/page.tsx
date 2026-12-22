import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React, { cache } from 'react'

import { loaded } from '@/components/blocks/Picture'
import { Prose } from '@/components/blocks/Prose'
import { Rows } from '@/components/Rows'
import { longDate } from '@/lib/dates'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ path: string[] }> }

/** The published page at this address, or else the published post. */
const find = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  const where = { slug: { equals: slug }, _status: { equals: 'published' } }

  const page = (await payload.find({ collection: 'pages', where, limit: 1 })).docs[0]
  if (page) return { page }
  const post = (await payload.find({ collection: 'posts', where, limit: 1 })).docs[0]
  return post ? { post } : null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find((await params).path.join('/'))
  if (!found) return { title: 'Page not found' }

  const { title, description, hideFromSearch } = found.page ?? found.post
  const summary = description || found.post?.excerpt
  const shared = loaded(found.post?.image)?.url
  return {
    title,
    ...(hideFromSearch && { robots: { index: false } }),
    // Without a summary the site's own description stays.
    ...(summary && { description: summary }),
    ...(shared && { openGraph: { title, images: [shared] } }),
  }
}

export default async function ContentPage({ params }: Props) {
  const found = await find((await params).path.join('/'))
  if (!found) notFound()

  if (found.page) {
    return (
      <main className={found.page.plainPage ? 'plain-page' : undefined}>
        <Rows rows={found.page.rows} />
      </main>
    )
  }

  const { title, date, body, rows, spacedList } = found.post

  return (
    <main>
      <article className="post">
        <h1>{title}</h1>
        <time dateTime={date}>{longDate(date)}</time>
        <Prose data={body} className={spacedList ? 'spaced-list' : undefined} />
        <Rows rows={rows} />
      </article>
    </main>
  )
}
