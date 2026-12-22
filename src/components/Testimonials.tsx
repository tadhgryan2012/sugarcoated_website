'use client'

import React, { useEffect, useState } from 'react'

type Props = { items: { quote: string; name: string }[] }

/** The comments under their heading, over the party picture. */
export function Testimonials({ items }: Props) {
  if (!items.length) return null

  return (
    <section className="testimonials">
      <h2>Testimonials</h2>
      <Slider items={items} />
    </section>
  )
}

/** One comment at a time, moving on by itself. */
export function Slider({ items }: Props) {
  const [{ index, previous, back }, setSlide] = useState<{
    index: number
    previous: number | null
    back: boolean
  }>({ index: 0, previous: null, back: false })
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const count = items.length

  useEffect(() => {
    if (count < 2 || hovered || focused) return
    // Read here, not in state: the server does not know the setting.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(
      () => setSlide({ index: (index + 1) % count, previous: index, back: false }),
      9000,
    )
    return () => clearTimeout(timer)
  }, [count, index, hovered, focused])

  if (!count) return null

  return (
    <div
      className="slider"
      data-back={back}
      // Mouse only: a touch screen would report a hover that never ends.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      // Keyboard only: a clicked dot keeps focus, and must not leave the slider stopped.
      onFocus={(e) => e.target.matches(':focus-visible') && setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
      }}
    >
      <div className="slides">
        {items.map((item, i) => (
          <figure
            key={i}
            aria-hidden={i !== index}
            data-state={
              i === index ? (previous === null ? 'first' : 'in') : i === previous ? 'out' : ''
            }
          >
            <blockquote>{item.quote}</blockquote>
            <figcaption>{item.name}</figcaption>
          </figure>
        ))}
      </div>
      {count > 1 && (
        <div className="dots">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Show testimonial ${i + 1}`}
              aria-current={i === index}
              onClick={() => {
                if (i !== index) setSlide({ index: i, previous: index, back: i < index })
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
