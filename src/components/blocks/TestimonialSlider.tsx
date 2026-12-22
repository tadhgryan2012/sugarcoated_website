import React from 'react'

import { Slider } from '@/components/Testimonials'
import type { TestimonialsBlock } from '@/payload-types'

export function TestimonialSlider({ items }: TestimonialsBlock) {
  const quotes = (items ?? []).flatMap(({ quote, name }) =>
    quote ? [{ quote, name: name ?? '' }] : [],
  )

  return <Slider items={quotes} />
}
