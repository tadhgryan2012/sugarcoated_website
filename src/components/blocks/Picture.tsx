import Image from 'next/image'
import React from 'react'

import type { Media } from '@/payload-types'

/** The picture, unless it is missing. A deleted one leaves nothing, or only its number. */
export const loaded = (media: number | Media | null | undefined): Media | null =>
  typeof media === 'object' && media?.url ? media : null

export function Picture({ media, sizes }: { media: Media; sizes: string }) {
  return (
    <Image
      src={media.url!}
      alt={media.alt ?? ''}
      width={media.width || 800}
      height={media.height || 600}
      sizes={sizes}
    />
  )
}
