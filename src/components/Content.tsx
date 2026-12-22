import React from 'react'

import { Prose } from '@/components/blocks/Prose'
import { Rows } from '@/components/Rows'
import { longDate } from '@/lib/dates'
import type { Page, Post } from '@/payload-types'

/** A page as visitors see it. */
export function PageContent({ page }: { page: Page }) {
  return (
    <main className={page.plainPage ? 'plain-page' : undefined}>
      <Rows rows={page.rows} />
    </main>
  )
}

/** A post as visitors see it. */
export function PostContent({ post }: { post: Post }) {
  const { title, date, body, rows, spacedList } = post

  return (
    <main>
      <article className="post">
        <h1>{title}</h1>
        {/* A draft may not have its date yet. */}
        {date && <time dateTime={date}>{longDate(date)}</time>}
        <Prose data={body} className={spacedList ? 'spaced-list' : undefined} />
        <Rows rows={rows} />
      </article>
    </main>
  )
}
