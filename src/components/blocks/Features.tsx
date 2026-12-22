import React from 'react'

import { safeHref } from '@/lib/links'
import type { FeaturesBlock } from '@/payload-types'

import { Carousel } from './Carousel'
import { loaded, Picture } from './Picture'

export function Features({ items, style }: FeaturesBlock) {
  const boxes = (items ?? []).filter((item) => loaded(item.image) || item.title || item.text)
  if (!boxes.length) return null

  const contents = boxes.map((item, i) => {
    const media = loaded(item.image)
    const href = safeHref(item.href)
    const content = (
      <>
        {media && <Picture media={media} sizes={style === 'carousel' ? '100vw' : '150px'} />}
        {item.title && <h3>{item.title}</h3>}
        {item.text && <p>{item.text}</p>}
      </>
    )
    return {
      key: item.id ?? i,
      node: href ? <a href={href}>{content}</a> : content,
    }
  })

  if (style === 'carousel') return <Carousel slides={contents.map((slide) => slide.node)} />

  return (
    <ul className={`block-features${style === 'boxes' ? ' boxes' : ''}`}>
      {contents.map(({ key, node }) => (
        <li key={key}>{node}</li>
      ))}
    </ul>
  )
}
