import React from 'react'

import { safeHref } from '@/lib/links'
import type { ButtonBlock } from '@/payload-types'

import { loaded } from './Picture'

export function Button({ label, href, file, colour, fullWidth, small, align }: ButtonBlock) {
  const upload = loaded(file)?.url
  const link = upload ?? safeHref(href)
  if (!label || !link) return null

  const classes = [
    'button',
    colour === 'blush' && 'button-blush',
    fullWidth && 'button-full',
    small && 'button-small',
  ]
  return (
    <div className={`block-button${align === 'left' ? ' place-left' : ''}`}>
      <a
        className={classes.filter(Boolean).join(' ')}
        href={link}
        target={upload ? '_blank' : undefined}
        rel={upload ? 'noopener noreferrer' : undefined}
      >
        {label}
      </a>
    </div>
  )
}
