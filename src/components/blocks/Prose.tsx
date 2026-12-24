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

// Each paragraph as a smaller heading; an empty one is only space.
const asHeadings: JSXConvertersFunction = (args) => ({
  ...converters(args),
  paragraph: ({ node, nodesToJSX }) =>
    node.children?.length ? (
      <h3 className="as-heading">{nodesToJSX({ nodes: node.children })}</h3>
    ) : (
      <p>
        <br />
      </p>
    ),
})

/** All the words as one heading, a new paragraph being a new line. */
export function Heading({
  data,
  level,
  className,
}: {
  data: Post['body']
  level: '1' | '2' | '3'
  className: string
}) {
  const lines: any[] = data?.root?.children ?? []
  if (!lines.some((line) => line.children?.length)) return null
  const Tag = `h${level}` as const
  const words = lines.flatMap((line, i) => [
    ...(i ? [{ type: 'linebreak', version: 1 }] : []),
    ...(line.children ?? []),
  ])

  return (
    <Tag className={`block-heading level-${level} ${className}`}>
      <RichText
        data={{ root: { ...data!.root, children: words } } as never}
        converters={converters}
        disableContainer
      />
    </Tag>
  )
}

export function Prose({
  data,
  className,
  headings,
}: {
  data: Post['body']
  className?: string
  headings?: boolean
}) {
  if (!data?.root?.children?.length) return null

  return (
    <RichText
      data={data as never}
      converters={headings ? asHeadings : converters}
      className={className ? `prose ${className}` : 'prose'}
    />
  )
}
