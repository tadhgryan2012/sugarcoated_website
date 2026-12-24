import React from 'react'

import type { RichTextBlock } from '@/payload-types'

import { Heading, Prose } from './Prose'
import { textClass } from './textClass'

export function Text(block: RichTextBlock) {
  const { content, level, font } = block
  const heading = font === 'heading' || font === 'card'
  const classes = textClass(block, 'body')
  const list = content?.root?.children?.some((node) => node.type === 'list')

  // A heading of the page, at the size of its place in it.
  if (level && !list) {
    return <Heading data={content} level={level} className={classes} />
  }
  // Words in heading lettering are headings too.
  return <Prose data={content} className={classes} headings={heading} />
}
