import React from 'react'

import type { HeadingBlock } from '@/payload-types'

import { textClass } from './textClass'

export function Heading(block: HeadingBlock) {
  if (!block.text) return null
  const level = block.level || '2'
  const Tag = `h${level}` as const

  return (
    <Tag
      className={`block-heading level-${level} ${textClass(block, 'heading')}${block.smallOnPhone ? ' small-on-phone' : ''}`}
    >
      {block.text}
    </Tag>
  )
}
