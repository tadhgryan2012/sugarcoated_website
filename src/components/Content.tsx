import { getPayload } from 'payload'
import React from 'react'

import { Prose } from '@/components/blocks/Prose'
import { Rows } from '@/components/Rows'
import { longDate } from '@/lib/dates'
import { eventsFor } from '@/lib/events'
import config from '@/payload.config'
import type { Page, Post } from '@/payload-types'

/** A page as visitors see it. */
export async function PageContent({ page, editable }: { page: Page; editable?: boolean }) {
  const events = await eventsFor(await getPayload({ config }), page.rows)
  return (
    <main className={page.plainPage ? 'plain-page' : undefined}>
      <Rows rows={page.rows} editable={editable} events={events} />
    </main>
  )
}

/** A post as visitors see it. */
export async function PostContent({ post, editable }: { post: Post; editable?: boolean }) {
  const { title, date, body, rows, spacedList } = post
  const events = await eventsFor(await getPayload({ config }), rows)

  return (
    <main>
      <article className="post">
        <h1>{title}</h1>
        {/* A draft may not have its date yet. */}
        {date && <time dateTime={date}>{longDate(date)}</time>}
        <Prose data={body} className={spacedList ? 'spaced-list' : undefined} />
        <Rows rows={rows} editable={editable} events={events} />
      </article>
    </main>
  )
}
