import { notFound, redirect } from 'next/navigation'
import React from 'react'

import { staffOnly } from '@/lib/staff'
import { toPuck } from '@/puck/convert'
import { VisualEditor } from '@/puck/VisualEditor'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const payload = await staffOnly()
  const { id } = await params
  const newsletter = await payload.findByID({
    collection: 'newsletters',
    id,
    depth: 1,
    disableErrors: true,
  })
  if (!newsletter) notFound()
  if (newsletter.state !== 'draft') redirect(`/admin/collections/newsletters/${id}`)
  const footer = await payload.findGlobal({ slug: 'footer' })

  return (
    <VisualEditor
      kind="newsletter"
      id={newsletter.id}
      title={newsletter.title}
      // A new one has an empty box, ready to put something in.
      data={toPuck(newsletter.rows?.length ? newsletter.rows : [{ columns: [{ blocks: [] }] }])}
      metadata={{ footer }}
    />
  )
}
