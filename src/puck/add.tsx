'use client'

import { registerOverlayPortal, useGetPuck } from '@puckeditor/core'
import React from 'react'

import { columnFields, defaults, rowFields, blockDefinitions, type Item } from './convert'

let made = 0
const id = (type: string) => `${type}-added-${Date.now()}-${made++}`

const block = (type: 'richText' | 'image'): Item => ({
  type,
  props: {
    id: id(type),
    ...defaults(blockDefinitions.find((b) => b.slug === type)!.fields),
    ...(type === 'richText' ? { content: '' } : {}),
  },
})

const column = (width: string, blocks: Item[]): Item => ({
  type: 'column',
  props: { id: id('column'), ...defaults(columnFields), width, blocks },
})

const rows = {
  Text: () => [column('full', [block('richText')])],
  Picture: () => [column('full', [block('image')])],
  '2 columns': () => [column('half', []), column('half', [])],
  '3 columns': () => [column('third', []), column('third', []), column('third', [])],
}

/** Buttons drawn on the page, which Puck would otherwise take as clicks on what is under them. */
function Choices({ names, choose }: { names: string[]; choose: (name: string) => void }) {
  return (
    <div
      className="add"
      ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
    >
      <span className="add-mark" aria-hidden>
        +
      </span>
      {names.map((name) => (
        <button key={name} type="button" onClick={() => choose(name)}>
          {name}
        </button>
      ))}
    </div>
  )
}

/** Adds a row below the one with this id, or at the end. */
export function AddRow({ after }: { after?: string }) {
  const getPuck = useGetPuck()

  const add = (name: string) => {
    const row: Item = {
      type: 'row',
      props: {
        id: id('row'),
        ...defaults(rowFields),
        columns: rows[name as keyof typeof rows](),
      },
    }
    getPuck().dispatch({
      type: 'setData',
      data: (data) => {
        const found = data.content.findIndex((item) => item.props.id === after)
        const at = found < 0 ? data.content.length : found + 1
        const content = [...data.content.slice(0, at), row as never, ...data.content.slice(at)]
        return { content }
      },
    })
  }

  return <Choices names={Object.keys(rows)} choose={add} />
}

/** Adds words or a picture to the foot of a column. */
export function AddToColumn({ column: columnId }: { column: string }) {
  const getPuck = useGetPuck()

  const add = (name: string) => {
    const item = block(name === 'Text' ? 'richText' : 'image')
    const inColumn = (entry: Item): Item =>
      entry.props.id === columnId
        ? { ...entry, props: { ...entry.props, blocks: [...(entry.props.blocks ?? []), item] } }
        : entry
    getPuck().dispatch({
      type: 'setData',
      data: (data) => ({
        content: (data.content as unknown as Item[]).map((row) => ({
          ...row,
          props: { ...row.props, columns: (row.props.columns ?? []).map(inColumn) },
        })) as never,
      }),
    })
  }

  return <Choices names={['Text', 'Picture']} choose={add} />
}
