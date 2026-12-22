import Image from 'next/image'
import React from 'react'

import { cropBox, parseCrop, shownRatio } from '@/lib/crop'
import type { Media } from '@/payload-types'

/** The picture, unless it is missing. A deleted one leaves nothing, or only its number. */
export const loaded = (media: number | Media | null | undefined): Media | null =>
  typeof media === 'object' && media?.url ? media : null

/** `frame` is the width over height to fill, when the picture is shown in a shape. */
export function Picture({
  media,
  sizes,
  crop,
  frame,
}: {
  media: Media
  sizes: string
  crop?: string | null
  frame?: number
}) {
  const width = media.width || 800
  const height = media.height || 600
  const trimmed = parseCrop(crop)
  const picture = (
    <Image
      src={media.url!}
      alt={media.alt ?? ''}
      width={width}
      height={height}
      sizes={sizes}
      style={
        trimmed
          ? { position: 'absolute', maxWidth: 'none', ...cropBox(width, height, crop, frame) }
          : undefined
      }
    />
  )
  if (!trimmed) return picture
  return (
    <span className="cropped" style={{ aspectRatio: frame ?? shownRatio(width, height, crop) }}>
      {picture}
    </span>
  )
}
