'use client'

import React, { useEffect, useRef, useState } from 'react'

import { pictureRows, shownRatio } from '@/lib/crop'
import { safeHref } from '@/lib/links'
import type { GalleryBlock } from '@/payload-types'

import { ImageView } from './ImageView'
import { loaded, Picture } from './Picture'

/** Pictures, under tabs when they are given any. */
const gaps: Record<string, number> = { none: 0, small: 10, medium: 24, large: 48 }

export function Gallery({ images, gap, shape, width, align }: GalleryBlock) {
  const [chosen, setChosen] = useState<string>()
  // How many landscape-and-a-bit pictures fit across, going by the room the gallery has.
  const [target, setTarget] = useState(3)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = box.current
    // Without it, rows stay as they are sized for an ordinary column.
    if (!element || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) =>
      setTarget(Math.max(1.4, entry.contentRect.width / 260)),
    )
    watch.observe(element)
    return () => watch.disconnect()
  }, [])
  const pictures = (images ?? []).flatMap(({ image, caption, group, crop, href }) => {
    const media = loaded(image)
    return media ? [{ media, caption, crop, href, group: group?.trim() ?? '' }] : []
  })
  if (!pictures.length) return null

  // A picture on its own can be given a size, and then stands where it is put.
  const [only] = pictures
  if (pictures.length === 1 && !only.caption && width && width !== 'auto') {
    return (
      <ImageView
        blockType="image"
        image={only.media}
        crop={only.crop}
        href={only.href}
        width={width}
        align={align}
        shape={shape === 'round' ? 'round' : 'natural'}
      />
    )
  }

  const groups = [...new Set(pictures.map((picture) => picture.group))]
  const current = chosen !== undefined && groups.includes(chosen) ? chosen : groups[0]

  const shapes: Record<string, number> = { square: 1, round: 1, tall: 9 / 16, wide: 4 / 3 }
  const frame = shapes[shape ?? '']
  const shown = pictures
    .filter((picture) => picture.group === current)
    .map((picture) => ({
      ...picture,
      ratio:
        frame ?? shownRatio(picture.media.width || 800, picture.media.height || 600, picture.crop),
    }))

  const space = gaps[gap ?? ''] ?? gaps.small

  return (
    <div
      className="block-gallery"
      ref={box}
      style={{ '--gap': `${space}px` } as React.CSSProperties}
    >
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
      {pictureRows(
        // Tall pictures count as a little wider, so that they are not packed in too small.
        shown.map((picture) => Math.max(picture.ratio, 0.8)),
        target,
      ).map((row, r) => {
        const sum = row.reduce((total, i) => total + shown[i].ratio, 0)
        return (
          // A row of very few is not let grow taller than the screen is likely to be, and
          // sits in the middle.
          <ul key={r} className={`shape-${shape || 'natural'}`} style={{ maxWidth: sum * 600 }}>
            {row.map((i) => {
              const { media, caption, crop, href } = shown[i]
              const link = safeHref(href)
              const inside = (
                <>
                  <Picture
                    media={media}
                    crop={crop}
                    frame={frame}
                    sizes="(max-width: 767px) 100vw, 600px"
                  />
                  {caption && <span>{caption}</span>}
                </>
              )
              return (
                // Times a thousand: shares that add up to less than one would not fill the row.
                <li key={`${current}-${i}`} style={{ flex: `${shown[i].ratio * 1000} 1 0` }}>
                  {link ? <a href={link}>{inside}</a> : inside}
                </li>
              )
            })}
          </ul>
        )
      })}
    </div>
  )
}
