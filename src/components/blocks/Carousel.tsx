'use client'

import React, { useEffect, useRef, useState } from 'react'

const waits: Record<string, number> = { slow: 8000, normal: 5000, fast: 3000 }

/** One slide along. Past either end it goes round to the other. */
export function slideAlong(track: Element | null | undefined, by: 1 | -1) {
  const first = track?.firstElementChild
  if (!track || !first) return
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0
  const step = first.getBoundingClientRect().width + gap
  const end = track.scrollWidth - track.clientWidth
  const at = track.scrollLeft
  const to = by > 0 ? (at >= end - 2 ? 0 : at + step) : at <= 2 ? end : at - step
  track.scrollTo({ left: to, behavior: 'smooth' })
}

export type CarouselLook = {
  perView?: string | null
  arrows?: string | null
  height?: number | null
  width?: number | null
  fill?: boolean | null
}

/** The classes and measures that give a carousel its size, on the site and in the editor. */
export function carouselLook({ perView, arrows, height, width, fill }: CarouselLook) {
  return {
    className: [
      'block-carousel',
      `arrows-${arrows || 'below'}`,
      height && 'sized',
      fill && 'filled',
    ]
      .filter(Boolean)
      .join(' '),
    style: {
      '--per': Number(perView) || 1,
      '--height': height ? `${height}px` : undefined,
      width: `${width || 100}%`,
    } as React.CSSProperties,
  }
}

export type Slide = { className: string; content: React.ReactNode }

/**
 * Slides in a line, a few on the screen at once. It can be swiped, moved with its buttons, and
 * made to move by itself, which stops while someone is pointing at it or has pressed pause.
 */
export function Carousel({
  auto,
  slides,
  ...look
}: CarouselLook & { auto?: string | null; slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const [busy, setBusy] = useState(false)
  const wait = waits[auto ?? '']
  const { className, style } = carouselLook(look)
  const fits = slides.length <= (Number(look.perView) || 1)

  useEffect(() => {
    if (!wait || paused || busy) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => slideAlong(track.current, 1), wait)
    return () => clearInterval(timer)
  }, [wait, paused, busy])

  return (
    <div
      className={`${className}${fits ? ' fits' : ''}`}
      aria-roledescription="carousel"
      style={style}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setBusy(true)}
      onPointerLeave={() => setBusy(false)}
      onFocus={(event) => event.target.matches(':focus-visible') && setBusy(true)}
      onBlur={() => setBusy(false)}
    >
      <div className="carousel-track" ref={track}>
        {slides.map((slide, i) => (
          <div className={slide.className} key={i}>
            {slide.content}
          </div>
        ))}
      </div>
      {slides.length > 1 && look.arrows !== 'none' && (
        <div className="carousel-controls">
          <button
            type="button"
            className="carousel-previous"
            aria-label="Previous slide"
            onClick={() => slideAlong(track.current, -1)}
          >
            ‹
          </button>
          {wait && (
            <button
              type="button"
              className="carousel-pause"
              aria-label={paused ? 'Play' : 'Pause'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? '▶' : '❚❚'}
            </button>
          )}
          <button
            type="button"
            className="carousel-next"
            aria-label="Next slide"
            onClick={() => slideAlong(track.current, 1)}
          >
            ›
          </button>
        </div>
      )}
    </div>
  )
}
