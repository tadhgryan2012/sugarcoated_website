'use client'

import { registerOverlayPortal, useGetPuck } from '@puckeditor/core'
import React from 'react'

import {
  columnFields,
  defaults,
  rowFields,
  blockDefinitions,
  withStyle,
  type Item,
} from './convert'

let made = 0
const id = (type: string) => `${type}-added-${Date.now()}-${made++}`

const block = (type: 'richText' | 'image'): Item => ({
  type,
  props: withStyle(type, {
    id: id(type),
    ...defaults(blockDefinitions.find((b) => b.slug === type)!.fields),
    ...(type === 'richText' ? { content: '' } : {}),
  }),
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

const widths = ['full', 'half', 'third', 'quarter']

/** Changes the columns of the rows that need it, and shares each such row out evenly again. */
function useColumns() {
  const getPuck = useGetPuck()

  return (change: (columns: Item[]) => Item[] | null) =>
    getPuck().dispatch({
      type: 'setData',
      data: (data) => ({
        content: (data.content as unknown as Item[]).map((row) => {
          const columns = change(row.props.columns ?? [])
          if (!columns) return row
          const width = widths[columns.length - 1]
          const shared = columns.map((c) => ({ ...c, props: { ...c.props, width } }))
          return { ...row, props: { ...row.props, columns: shared } }
        }) as never,
      }),
    })
}

export function RemoveColumn({ column: columnId }: { column: string }) {
  const change = useColumns()
  const remove = () =>
    change((columns) => {
      const left = columns.filter((c) => c.props.id !== columnId)
      return left.length && left.length < columns.length ? left : null
    })

  return (
    <div
      className="column-remove"
      ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
    >
      <button type="button" aria-label="Remove column" title="Remove column" onClick={remove}>
        ×
      </button>
    </div>
  )
}

/** A new empty column at one side of a row. */
export function AddColumn({ row, side }: { row: string; side: 'left' | 'right' }) {
  const getPuck = useGetPuck()
  const change = useColumns()
  const label = `Add a column on the ${side}`
  const add = () => {
    const found = (getPuck().appState.data.content as unknown as Item[]).find(
      (item) => item.props.id === row,
    )
    const ids = (found?.props.columns ?? []).map((c: Item) => c.props.id).join()
    change((columns) => {
      if (columns.map((c) => c.props.id).join() !== ids || columns.length >= 4) return null
      const made = column('full', [])
      return side === 'left' ? [made, ...columns] : [...columns, made]
    })
  }

  return (
    <div className={`row-side row-side-${side}`}>
      <div
        className="add"
        ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
      >
        <button type="button" aria-label={label} title={label} onClick={add}>
          +
        </button>
      </div>
    </div>
  )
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
