'use client'

import { ActionBar, registerOverlayPortal, useGetPuck } from '@puckeditor/core'
import React, { useState } from 'react'
import { createPortal } from 'react-dom'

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

/** What a new one starts with, so that there is something to see and type over. */
const starters: Record<string, Record<string, unknown>> = {
  richText: { content: '' },
  button: { label: 'Contact me', href: '/contact' },
  features: {
    style: 'boxes',
    items: [1, 2, 3].map((n) => ({ title: `Card ${n}`, text: 'A few words about it' })),
  },
  faq: { items: [{ question: 'Your question', answer: 'The answer' }] },
  testimonials: { items: [{ quote: 'What a customer said', name: 'Their name' }] },
  table: { rows: [{ cells: 'First column\nSecond column' }] },
}

const choices: { name: string; type: string; about: string; props?: Record<string, unknown> }[] = [
  { name: 'Text', type: 'richText', about: 'A title or a paragraph' },
  { name: 'Picture', type: 'image', about: 'One picture' },
  { name: 'Button', type: 'button', about: 'Takes people to another page' },
  { name: 'Picture gallery', type: 'gallery', about: 'Pictures in a grid' },
  {
    name: 'Picture carousel',
    type: 'gallery',
    about: 'Pictures to scroll through',
    props: { layout: 'carousel' },
  },
  { name: 'Cards', type: 'features', about: 'Boxes side by side' },
  { name: 'Questions and answers', type: 'faq', about: 'Answers open when clicked' },
  { name: 'Customer comments', type: 'testimonials', about: 'What people have said' },
  { name: 'Table', type: 'table', about: 'Lines and columns' },
  { name: 'Form', type: 'form', about: 'One of your forms' },
]

const newBlock = (type: string, props: Record<string, unknown> = {}): Item => ({
  type,
  props: withStyle(type, {
    id: id(type),
    ...defaults(blockDefinitions.find((b) => b.slug === type)!.fields),
    ...starters[type],
    ...props,
  }),
})

const column = (width: string, blocks: Item[]): Item => ({
  type: 'column',
  props: { id: id('column'), ...defaults(columnFields), width, blocks },
})

const row = (): Item => ({
  type: 'row',
  props: { id: id('row'), ...defaults(rowFields), columns: [column('full', [])] },
})

const widths = ['full', 'half', 'third', 'quarter']

/** A row with these columns, shared out evenly. */
const withColumns = (of: Item, columns: Item[]): Item => ({
  ...of,
  props: {
    ...of.props,
    columns: columns.map((c) => ({
      ...c,
      props: { ...c.props, width: widths[columns.length - 1] },
    })),
  },
})

/** Changes the page, then picks what was made, so that its own buttons are there at once. */
function useChange() {
  const getPuck = useGetPuck()

  return (change: (rows: Item[]) => Item[], pick?: string) => {
    getPuck().dispatch({
      type: 'setData',
      data: (data) => ({ content: change(data.content as unknown as Item[]) as never }),
    })
    const itemSelector = pick ? getPuck().getSelectorForId(pick) : null
    getPuck().dispatch({ type: 'setUi', ui: { itemSelector: itemSelector ?? null } })
  }
}

/** The one button on a page with nothing on it. */
export function AddFirstRow() {
  const change = useChange()

  return (
    <div
      className="add"
      ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
    >
      <button
        type="button"
        onClick={() => {
          const made = row()
          change((rows) => [...rows, made], made.props.columns[0].props.id)
        }}
      >
        + Add a row
      </button>
    </div>
  )
}

/**
 * The chooser, over the whole screen. It is put on the editor's own document rather than the
 * page being edited, so that it is full size and always in view.
 */
function Chooser({ close, children }: { close: () => void; children: React.ReactNode }) {
  return createPortal(
    <dialog
      className="chooser"
      aria-label="Add to the page"
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      onClose={close}
      // Otherwise the click carries on to the box behind.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header>
        <h2>What would you like to add?</h2>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </header>
      {children}
    </dialog>,
    window.document.body,
  )
}

/** What can be added to or taken from the box that is picked, for the black bar above it. */
export function BoxActions() {
  const getPuck = useGetPuck()
  const change = useChange()
  const [choosing, setChoosing] = useState(false)
  const { selectedItem: item, getParentById } = getPuck()
  if (!item) return null

  const selected = item as unknown as Item
  const parent = (of: Item) => getParentById(of.props.id) as unknown as Item | undefined
  // The row, column and words or picture that were clicked on, as far down as the click went.
  const block = selected.type === 'row' || selected.type === 'column' ? undefined : selected
  const inColumn = block ? parent(block) : selected.type === 'column' ? selected : undefined
  const inRow = inColumn ? parent(inColumn) : selected
  if (!inRow) return null

  const columns: Item[] = inRow.props.columns ?? []
  const at = columns.findIndex((c) => c.props.id === inColumn?.props.id)
  const changeRow = (next: Item[], pick?: string) =>
    change(
      (rows) => rows.map((r) => (r.props.id === inRow.props.id ? withColumns(r, next) : r)),
      pick,
    )

  const addBlock = (type: string, props?: Record<string, unknown>) => {
    const made = newBlock(type, props)
    const blocks: Item[] = [...(inColumn!.props.blocks ?? [])]
    const after = blocks.findIndex((b) => b.props.id === block?.props.id)
    blocks.splice(after < 0 ? blocks.length : after + 1, 0, made)
    changeRow(
      columns.map((c, i) => (i === at ? { ...c, props: { ...c.props, blocks } } : c)),
      made.props.id,
    )
  }

  const addColumn = (where: number) => {
    const made = column('full', [])
    changeRow([...columns.slice(0, where), made, ...columns.slice(where)], made.props.id)
  }

  const addRow = () => {
    const made = row()
    change((rows) => {
      const after = rows.findIndex((r) => r.props.id === inRow.props.id)
      return [...rows.slice(0, after + 1), made, ...rows.slice(after + 1)]
    }, made.props.columns[0].props.id)
  }

  const action = (label: string, words: string, run: () => void) => (
    <ActionBar.Action label={label} onClick={run}>
      <span className="box-action">{words}</span>
    </ActionBar.Action>
  )

  const choose = (run: () => void) => () => {
    setChoosing(false)
    run()
  }
  const tile = (name: string, about: string, run: () => void) => (
    <button key={name} type="button" aria-label={name} onClick={choose(run)}>
      <strong>{name}</strong>
      <span>{about}</span>
    </button>
  )

  return (
    <>
      <ActionBar.Group>{action('Add', '+ Add', () => setChoosing(true))}</ActionBar.Group>
      {choosing && (
        <Chooser close={() => setChoosing(false)}>
          {inColumn && (
            <>
              <h3>In this box</h3>
              <div className="tiles">
                {choices.map((c) => tile(c.name, c.about, () => addBlock(c.type, c.props)))}
              </div>
            </>
          )}
          <h3>A new box</h3>
          <div className="tiles">
            {/* Four columns are as many as a row holds. */}
            {columns.length < 4 && (
              <>
                {tile('Column on the left', 'Beside this one', () => addColumn(Math.max(at, 0)))}
                {tile('Column on the right', 'Beside this one', () =>
                  addColumn(at < 0 ? columns.length : at + 1),
                )}
              </>
            )}
            {tile('Row below', 'Under everything here', addRow)}
          </div>
        </Chooser>
      )}
      {inColumn && columns.length > 1 && (
        <ActionBar.Group>
          {action('Remove column', 'Remove column', () =>
            changeRow(columns.filter((_, i) => i !== at)),
          )}
        </ActionBar.Group>
      )}
      {selected.type === 'column' && columns.length === 1 && (
        <ActionBar.Group>
          {action('Remove row', 'Remove row', () =>
            change((rows) => rows.filter((r) => r.props.id !== inRow.props.id)),
          )}
        </ActionBar.Group>
      )}
    </>
  )
}
