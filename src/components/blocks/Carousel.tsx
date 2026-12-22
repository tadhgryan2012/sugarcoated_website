'use client'

import React, { useState } from 'react'

/** One slide at a time, going round. All of them are on the page, for search engines. */
export function Carousel({ slides }: { slides: React.ReactNode[] }) {
  const [at, setAt] = useState(0)
  const current = Math.min(at, slides.length - 1)
  const move = (by: number) => setAt((current + by + slides.length) % slides.length)

  return (
    <div className="block-carousel" aria-roledescription="carousel">
      {slides.map((slide, i) => (
        <div key={i} hidden={i !== current}>
          {slide}
        </div>
      ))}
      {slides.length > 1 && (
        <div className="carousel-controls">
          <button type="button" aria-label="Previous slide" onClick={() => move(-1)}>
            ‹
          </button>
          <span>
            {current + 1} of {slides.length}
          </span>
          <button type="button" aria-label="Next slide" onClick={() => move(1)}>
            ›
          </button>
        </div>
      )}
    </div>
  )
}
