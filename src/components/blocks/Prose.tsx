import type {
  SerializedAutoLinkNode,
  SerializedLinkNode,
  SerializedUploadNode,
} from '@payloadcms/richtext-lexical'
import {
  type JSXConverterArgs,
  type JSXConvertersFunction,
  RichText,
} from '@payloadcms/richtext-lexical/react'
import React from 'react'

import { safeHref } from '@/lib/links'
import type { Media, Post } from '@/payload-types'

import { loaded, Picture } from './Picture'

type LinkFields = {
  linkType?: string
  url?: string | null
  newTab?: boolean | null
  doc?: { relationTo?: string; value?: unknown } | null
}

function linkHref({ linkType, url, doc }: LinkFields) {
  if (linkType !== 'internal') return safeHref(url)
  const slug = (doc?.value as { slug?: string } | null | undefined)?.slug
  if (!slug) return undefined
  return safeHref(doc?.relationTo === 'products' ? `/product/${slug}` : `/${slug}`)
}

// The usual converters link to whatever is stored and fail on a deleted picture.
const converters: JSXConvertersFunction = ({ defaultConverters }) => {
  const link = <T extends SerializedLinkNode | SerializedAutoLinkNode>({
    node,
    nodesToJSX,
  }: JSXConverterArgs<T>) => {
    const children = nodesToJSX({ nodes: node.children })
    const href = linkHref(node.fields as LinkFields)
    if (!href) return <>{children}</>
    const { newTab } = node.fields
    return (
      <a
        href={href}
        target={newTab ? '_blank' : undefined}
        rel={newTab ? 'noopener noreferrer' : undefined}
      >
        {children}
      </a>
    )
  }

  return {
    ...defaultConverters,
    link,
    autolink: link,
    upload: ({ node }: { node: SerializedUploadNode }) => {
      const media = loaded(node.value as number | Media | null)
      return media && <Picture media={media} sizes="(max-width: 767px) 100vw, 800px" />
    },
  }
}

export function Prose({ data, className }: { data: Post['body']; className?: string }) {
  if (!data?.root?.children?.length) return null

  return (
    <RichText
      data={data as never}
      converters={converters}
      className={className ? `prose ${className}` : 'prose'}
    />
  )
}
