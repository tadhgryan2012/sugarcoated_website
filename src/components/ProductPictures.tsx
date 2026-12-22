'use client'

import Image from 'next/image'
import React, { useState } from 'react'

import type { Media } from '@/payload-types'

import { Picture } from './blocks/Picture'

/** The main picture, with small ones under it to choose from. */
export function ProductPictures({ pictures }: { pictures: Media[] }) {
  const [chosen, setChosen] = useState(0)
  const large = pictures[chosen] ?? pictures[0]

  return (
    <div className="product-pictures">
      <div className="product-picture">
        <Picture media={large} sizes="(max-width: 767px) 100vw, 547px" />
      </div>
      {pictures.length > 1 && (
        <ul>
          {pictures.map((media, i) => (
            <li key={media.id}>
              <button
                type="button"
                aria-label={`Show picture ${i + 1}`}
                aria-pressed={media === large}
                onClick={() => setChosen(i)}
              >
                <Image src={media.url!} alt="" fill sizes="137px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
