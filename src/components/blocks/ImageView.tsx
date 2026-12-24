import React from 'react'

import { safeHref } from '@/lib/links'
import type { ImageBlock } from '@/payload-types'

import { loaded, Picture } from './Picture'

export function ImageView({ image, width, shape, behind, href, align, crop }: ImageBlock) {
  const media = loaded(image)
  if (!media) return null
  const link = safeHref(href)
  const back = loaded(behind)
  const picture = (
    <Picture
      media={media}
      crop={crop}
      frame={shape === 'round' ? 1 : undefined}
      sizes="(max-width: 767px) 100vw, 570px"
    />
  )

  const front = (
    <div
      className={[
        `block-image width-${width || 'full'}`,
        shape === 'round' && 'shape-round',
        align === 'left' && 'place-left',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {link ? <a href={link}>{picture}</a> : picture}
    </div>
  )
  if (!back) return front

  return (
    <div className="block-layered">
      <Picture media={back} sizes="(max-width: 767px) 100vw, 800px" />
      {front}
    </div>
  )
}
