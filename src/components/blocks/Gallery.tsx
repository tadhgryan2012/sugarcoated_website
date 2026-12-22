'use client'

import React, { useEffect, useRef, useState } from 'react'

import { pictureRows, shownRatio } from '@/lib/crop'
import type { GalleryBlock } from '@/payload-types'

import { loaded, Picture } from './Picture'

/** Pictures, under tabs when they are given any. */
export function Gallery({ images, columns, shape }: GalleryBlock) {
  const [chosen, setChosen] = useState<string>()
  // How many landscape-and-a-bit pictures fit across, going by the room the gallery has.
  const [target, setTarget] = useState(3)
  const box = useRef<HTMLDivElement>(null)
  const automatic = columns === 'auto'
  useEffect(() => {
    const element = box.current
    if (!element || !automatic) return
    const watch = new ResizeObserver(([entry]) =>
      setTarget(Math.max(1.4, entry.contentRect.width / 260)),
    )
    watch.observe(element)
    return () => watch.disconnect()
  }, [automatic])
  const pictures = (images ?? []).flatMap(({ image, caption, group, crop }) => {
    const media = loaded(image)
    return media ? [{ media, caption, crop, group: group?.trim() ?? '' }] : []
  })
  if (!pictures.length) return null

  const groups = [...new Set(pictures.map((picture) => picture.group))]
  const current = chosen !== undefined && groups.includes(chosen) ? chosen : groups[0]

  const shapes: Record<string, number> = { square: 1, tall: 9 / 16, wide: 4 / 3 }
  const frame = shapes[shape ?? '']
  const shown = pictures
    .filter((picture) => picture.group === current)
    .map((picture) => ({
      ...picture,
      ratio:
        frame ?? shownRatio(picture.media.width || 800, picture.media.height || 600, picture.crop),
    }))

  const item = (i: number, style: React.CSSProperties) => {
    const { media, caption, crop } = shown[i]
    return (
      <li key={`${current}-${i}`} style={style}>
        <Picture media={media} crop={crop} frame={frame} sizes="(max-width: 767px) 100vw, 380px" />
        {caption && <span>{caption}</span>}
      </li>
    )
  }

  return (
    <div className="block-gallery" ref={box}>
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
      {automatic ? (
        pictureRows(
          shown.map((picture) => picture.ratio),
          target,
        ).map((row, r) => {
          const sum = row.reduce((total, i) => total + shown[i].ratio, 0)
          return (
            // A row of very few is not let grow taller than the screen is likely to be.
            <ul
              key={r}
              className={`justified shape-${shape || 'natural'}`}
              style={{ maxWidth: sum * 600 }}
            >
              {row.map((i) => item(i, { flex: `${shown[i].ratio} 1 0` }))}
            </ul>
          )
        })
      ) : (
        // One picture on its own has the whole width.
        <ul
          className={`columns-${pictures.length === 1 ? '1' : columns || '4'} shape-${shape || 'natural'}`}
        >
          {shown.map((picture, i) =>
            item(i, {
              // Height as a share of the width, so the pictures can be packed closely.
              '--rows': Math.round(200 / picture.ratio),
            } as React.CSSProperties),
          )}
        </ul>
      )}
    </div>
  )
}
