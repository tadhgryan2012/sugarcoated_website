'use client'

import React, { useEffect, useRef, useState } from 'react'

const waits: Record<string, number> = { slow: 8000, normal: 5000, fast: 3000 }

/**
 * Slides in a line, a few on the screen at once. It can be swiped, moved with the arrows, and
 * made to move by itself, which stops while someone is pointing at it or has pressed pause.
 */
export function Carousel({
  perView,
  auto,
  slides,
}: {
  perView?: string | null
  auto?: string | null
  slides: React.ReactNode[]
}) {
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const [busy, setBusy] = useState(false)
  const per = Number(perView) || 1
  const wait = waits[auto ?? '']

  function move(by: 1 | -1) {
    const element = track.current
    const first = element?.firstElementChild
    if (!element || !first) return
    const step =
      first.getBoundingClientRect().width + parseFloat(getComputedStyle(element).columnGap)
    const end = element.scrollWidth - element.clientWidth
    const at = element.scrollLeft
    // Past either end it goes round to the other.
    const to = by > 0 ? (at >= end - 2 ? 0 : at + step) : at <= 2 ? end : at - step
    element.scrollTo({ left: to, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!wait || paused || busy) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => move(1), wait)
    return () => clearInterval(timer)
  }, [wait, paused, busy])

  return (
    <div
      className={`block-carousel${slides.length <= per ? ' fits' : ''}`}
      aria-roledescription="carousel"
      style={{ '--per': per } as React.CSSProperties}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setBusy(true)}
      onPointerLeave={() => setBusy(false)}
      onFocus={(event) => event.target.matches(':focus-visible') && setBusy(true)}
      onBlur={() => setBusy(false)}
    >
      <div className="carousel-track" ref={track}>
        {slides.map((slide, i) => (
          <div className="carousel-slide" key={i}>
            {slide}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="carousel-controls">
          <button type="button" aria-label="Previous slide" onClick={() => move(-1)}>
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
          <button type="button" aria-label="Next slide" onClick={() => move(1)}>
            ›
          </button>
        </div>
      )}
    </div>
  )
}
