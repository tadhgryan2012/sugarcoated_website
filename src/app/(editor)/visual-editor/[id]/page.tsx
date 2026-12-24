import { notFound } from 'next/navigation'
import React from 'react'

import { staffOnly } from '@/lib/staff'
import { toPuck } from '@/puck/convert'
import { VisualEditor } from '@/puck/VisualEditor'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const payload = await staffOnly()
  const { id } = await params
  const page = await payload.findByID({
    collection: 'pages',
    id,
    draft: true,
    depth: 1,
    disableErrors: true,
  })
  if (!page) notFound()
  const [header, footer] = await Promise.all([
    payload.findGlobal({ slug: 'header' }),
    payload.findGlobal({ slug: 'footer' }),
  ])

  return (
    <VisualEditor
      id={page.id}
      title={page.title}
      data={toPuck(page.rows)}
      metadata={{ header, footer, plain: Boolean(page.plainPage) }}
    />
  )
}
