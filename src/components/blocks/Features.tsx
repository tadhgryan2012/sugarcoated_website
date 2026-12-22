import React from 'react'

import { safeHref } from '@/lib/links'
import type { FeaturesBlock } from '@/payload-types'

import { loaded, Picture } from './Picture'

export function Features({ items, style }: FeaturesBlock) {
  const boxes = (items ?? []).filter((item) => loaded(item.image) || item.title || item.text)
  if (!boxes.length) return null

  return (
    <ul className={`block-features${style === 'boxes' ? ' boxes' : ''}`}>
      {boxes.map((item, i) => {
        const media = loaded(item.image)
        const href = safeHref(item.href)
        const content = (
          <>
            {media && <Picture media={media} sizes="150px" />}
            {item.title && <h3>{item.title}</h3>}
            {item.text && <p>{item.text}</p>}
          </>
        )
        return <li key={item.id ?? i}>{href ? <a href={href}>{content}</a> : content}</li>
      })}
    </ul>
  )
}
