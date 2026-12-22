import React from 'react'

import type { RichTextBlock } from '@/payload-types'

import { Prose } from './Prose'
import { textClass } from './textClass'

export function Text(block: RichTextBlock) {
  const { bullets, spacedList, indent, smallOnPhone } = block
  const classes = [
    textClass(block, 'body'),
    bullets?.startsWith('arrows') && 'arrows',
    bullets === 'arrowsInline' && 'arrows-inline',
    spacedList && 'spaced-list',
    indent && 'indent',
    smallOnPhone && 'small-on-phone',
  ]
  return <Prose data={block.content} className={classes.filter(Boolean).join(' ')} />
}
