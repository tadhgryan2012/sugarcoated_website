import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import React from 'react'

import { PageContent, PostContent } from '@/components/Content'
import { PreviewLinks } from '@/components/PreviewLinks'
import { RefreshOnSave } from '@/components/RefreshOnSave'
import { staffOnly } from '@/lib/staff'
import ProductPage from '../../../product/[slug]/page'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Preview', robots: { index: false } }

type Props = { params: Promise<{ collection: string; id: string }> }

/** The newest draft of one document, as it will look once published. */
export default async function Preview({ params }: Props) {
  const payload = await staffOnly()
  const { collection, id } = await params
  if (collection !== 'pages' && collection !== 'posts' && collection !== 'products') notFound()
  const found = { id, draft: true, disableErrors: true } as const

  let shown: React.ReactNode
  if (collection === 'pages') {
    const page = await payload.findByID({ collection, ...found })
    shown = page && <PageContent page={page} editable />
  } else if (collection === 'posts') {
    const post = await payload.findByID({ collection, ...found })
    shown = post && <PostContent post={post} editable />
  } else {
    const product = await payload.findByID({ collection, ...found })
    shown = product?.slug ? (
      <ProductPage params={Promise.resolve({ slug: product.slug })} />
    ) : (
      product && (
        <main className="shop">
          <p>Give the product a web address to see its page here.</p>
        </main>
      )
    )
  }
  if (!shown) notFound()

  return (
    <>
      <RefreshOnSave />
      <PreviewLinks />
      {shown}
    </>
  )
}
