import React from 'react'

import type { ComingEvent } from '@/lib/events'
import type { Page } from '@/payload-types'

import { Button } from './blocks/Button'
import { Carousel } from './blocks/Carousel'
import { Events } from './blocks/Events'
import { Faq } from './blocks/Faq'
import { Form } from './blocks/Form'
import { Gallery } from './blocks/Gallery'
import { ImageView } from './blocks/ImageView'
import { loaded } from './blocks/Picture'
import { Text } from './blocks/Text'

type Row = NonNullable<Page['rows']>[number]
type BlockData = NonNullable<Row['columns'][number]['blocks']>[number]

export function Block({ block, events }: { block: BlockData; events?: ComingEvent[] }) {
  switch (block.blockType) {
    case 'richText':
      return <Text {...block} />
    case 'image':
      return <ImageView {...block} />
    case 'gallery':
      return <Gallery {...block} />
    case 'button':
      return <Button {...block} />
    case 'faq':
      return <Faq {...block} />
    case 'form':
      return <Form {...block} />
    case 'events':
      return <Events {...block} events={events} />
    case 'slider': {
      // A slide with nothing in it yet is not shown.
      const slides = (block.slides ?? []).filter((slide) => slide.blocks?.length)
      if (!slides.length) return null
      return (
        <Carousel
          perView={block.perView}
          arrows={block.arrows}
          height={block.height}
          width={block.width}
          fill={block.fill}
          auto={block.auto}
          slides={slides.map((slide) => ({
            className: slideClasses(slide),
            content: slide.blocks!.map((inside, i) => (
              <Block key={inside.id ?? i} block={inside as BlockData} />
            )),
          }))}
        />
      )
    }
    default:
      return null
  }
}

type Column = Row['columns'][number]

export const slideClasses = (slide: { box?: string | null }) =>
  ['carousel-slide', ['pink', 'white'].includes(slide.box ?? '') && `box box-${slide.box}`]
    .filter(Boolean)
    .join(' ')

const rowPicture = (row: Row) => (row.background === 'image' ? loaded(row.backgroundImage) : null)

export function rowClasses(row: Row) {
  const picture = rowPicture(row)
  // A picture background without its picture is no background.
  const background = (row.background === 'image' && !picture ? 'none' : row.background) || 'none'
  const classes = [
    'row',
    `row-${background}`,
    `space-${row.spacing || 'normal'}`,
    ['zigzag', 'clouds'].includes(row.edge ?? '') && background !== 'none' && `edge-${row.edge}`,
    row.hideOnPhone && 'hide-on-phone',
    picture && row.backgroundFit === 'whole' && 'fit-whole',
  ]
  return classes.filter(Boolean).join(' ')
}

export function rowStyle(row: Row) {
  const picture = rowPicture(row)
  return picture
    ? ({ '--picture': `url(${JSON.stringify(picture.url)})` } as React.CSSProperties)
    : undefined
}

export function columnClasses(column: Column) {
  return [
    `column column-${column.width || 'full'}`,
    ['pink', 'white', 'card'].includes(column.box ?? '') && `box box-${column.box}`,
    column.hideOnPhone && 'hide-on-phone',
  ]
    .filter(Boolean)
    .join(' ')
}

/** `editable` marks each block, so that the admin's preview can tell which was clicked. */
export function Rows({
  rows,
  editable,
  events,
}: {
  rows: Page['rows']
  editable?: boolean
  events?: ComingEvent[]
}) {
  if (!rows?.length) return null

  return (
    <div className="rows">
      {rows.map((row, r) => {
        return (
          <section key={row.id ?? r} className={rowClasses(row)} style={rowStyle(row)}>
            <div className="row-inner">
              {(row.columns ?? []).map((column, c) => (
                <div key={column.id ?? c} className={columnClasses(column)}>
                  {(column.blocks ?? []).map((block, b) => (
                    <React.Fragment key={block.id ?? b}>
                      {/* A template takes no room, so the page looks the same. */}
                      {editable && <template data-edit={`rows.${r}.columns.${c}.blocks.${b}`} />}
                      {block.hideOnPhone ? (
                        <div className="hide-on-phone">
                          <Block block={block} events={events} />
                        </div>
                      ) : (
                        <Block block={block} events={events} />
                      )}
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
