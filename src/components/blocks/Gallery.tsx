'use client'

import React, { useState } from 'react'

import type { GalleryBlock } from '@/payload-types'

import { loaded, Picture } from './Picture'

/** Pictures, under tabs when they are given any. */
export function Gallery({ images, columns, shape }: GalleryBlock) {
  const [chosen, setChosen] = useState<string>()
  const pictures = (images ?? []).flatMap(({ image, caption, group }) => {
    const media = loaded(image)
    return media ? [{ media, caption, group: group?.trim() ?? '' }] : []
  })
  if (!pictures.length) return null

  const groups = [...new Set(pictures.map((picture) => picture.group))]
  const current = chosen !== undefined && groups.includes(chosen) ? chosen : groups[0]

  return (
    <div className="block-gallery">
      {groups.length > 1 && (
        <div className="tabs">
          {groups.map((group) => (
            <button
              key={group}
              type="button"
              aria-pressed={group === current}
              onClick={() => setChosen(group)}
            >
              {/* Pictures that were given no tab. */}
              {group || 'Other'}
            </button>
          ))}
        </div>
      )}
      {/* One picture on its own has the whole width. */}
      <ul
        className={`columns-${pictures.length === 1 ? '1' : columns || '4'} shape-${shape || 'natural'}`}
      >
        {pictures
          .filter((picture) => picture.group === current)
          .map(({ media, caption }, i) => (
            <li
              key={`${current}-${i}`}
              style={
                {
                  // Height as a share of the width, so the pictures can be packed closely.
                  '--rows': Math.round(((media.height || 600) / (media.width || 800)) * 200),
                } as React.CSSProperties
              }
            >
              <Picture media={media} sizes="(max-width: 767px) 100vw, 380px" />
              {caption && <span>{caption}</span>}
            </li>
          ))}
      </ul>
    </div>
  )
}
