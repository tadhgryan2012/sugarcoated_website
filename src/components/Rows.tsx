import React from 'react'

import type { Page } from '@/payload-types'

import { Button } from './blocks/Button'
import { Faq } from './blocks/Faq'
import { Features } from './blocks/Features'
import { Form } from './blocks/Form'
import { Gallery } from './blocks/Gallery'
import { Heading } from './blocks/Heading'
import { ImageView } from './blocks/ImageView'
import { loaded } from './blocks/Picture'
import { Table } from './blocks/Table'
import { TestimonialSlider } from './blocks/TestimonialSlider'
import { Text } from './blocks/Text'

type Row = NonNullable<Page['rows']>[number]
type BlockData = NonNullable<Row['columns'][number]['blocks']>[number]

function Block({ block }: { block: BlockData }) {
  switch (block.blockType) {
    case 'heading':
      return <Heading {...block} />
    case 'richText':
      return <Text {...block} />
    case 'image':
      return <ImageView {...block} />
    case 'gallery':
      return <Gallery {...block} />
    case 'button':
      return <Button {...block} />
    case 'features':
      return <Features {...block} />
    case 'faq':
      return <Faq {...block} />
    case 'testimonials':
      return <TestimonialSlider {...block} />
    case 'form':
      return <Form {...block} />
    case 'table':
      return <Table {...block} />
    default:
      return null
  }
}

/** `editable` marks each block, so that the admin's preview can tell which was clicked. */
export function Rows({ rows, editable }: { rows: Page['rows']; editable?: boolean }) {
  if (!rows?.length) return null

  return (
    <div className="rows">
      {rows.map((row, r) => {
        const picture = row.background === 'image' ? loaded(row.backgroundImage) : null
        // A picture background without its picture is no background.
        const background =
          (row.background === 'image' && !picture ? 'none' : row.background) || 'none'
        const classes = [
          'row',
          `row-${background}`,
          `space-${row.spacing || 'normal'}`,
          ['wide', 'narrow'].includes(row.width ?? '') && `row-${row.width}`,
          ['zigzag', 'clouds'].includes(row.edge ?? '') &&
            background !== 'none' &&
            `edge-${row.edge}`,
          row.align === 'top' && 'line-up-top',
          row.reverseOnPhone && 'reverse-on-phone',
          picture && row.backgroundFit === 'whole' && 'fit-whole',
        ]
        return (
          <section
            key={row.id ?? r}
            className={classes.filter(Boolean).join(' ')}
            style={
              picture
                ? ({ '--picture': `url(${JSON.stringify(picture.url)})` } as React.CSSProperties)
                : undefined
            }
          >
            <div className="row-inner">
              {(row.columns ?? []).map((column, c) => (
                <div
                  key={column.id ?? c}
                  className={[
                    `column column-${column.width || 'full'}`,
                    ['pink', 'white'].includes(column.box ?? '') && `box box-${column.box}`,
                    column.hideOnPhone && 'hide-on-phone',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {(column.blocks ?? []).map((block, b) => (
                    <React.Fragment key={block.id ?? b}>
                      {/* A template takes no room, so the page looks the same. */}
                      {editable && <template data-edit={`rows.${r}.columns.${c}.blocks.${b}`} />}
                      <Block block={block} />
                    </React.Fragment>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
