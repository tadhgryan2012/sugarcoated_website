'use client'

import { ActionBar, createUsePuck, registerOverlayPortal, useGetPuck } from '@puckeditor/core'
import React, { useState } from 'react'
import { createPortal } from 'react-dom'

import { inSlides } from './allowed'
import {
  columnFields,
  defaults,
  rowFields,
  slideFields,
  blockDefinitions,
  withStyle,
  type Item,
} from './convert'
import { useKind } from './kind'

let made = 0
const id = (type: string) => `${type}-added-${Date.now()}-${made++}`

/** What a new one starts with, so that there is something to see and type over. */
const starters: Record<string, Record<string, unknown>> = {
  richText: { content: '' },
  button: { label: 'Contact me', href: '/contact' },
  faq: { items: [{ question: 'Your question', answer: 'The answer' }] },
}

const choices: { name: string; type: string; about: string; props?: Record<string, unknown> }[] = [
  { name: 'Text', type: 'richText', about: 'A heading, a paragraph or a list' },
  { name: 'Pictures', type: 'gallery', about: 'One picture, or several' },
  { name: 'Button', type: 'button', about: 'Takes people to another page' },
  { name: 'Carousel', type: 'slider', about: 'Slides that move along' },
  { name: 'Questions and answers', type: 'faq', about: 'Answers open when clicked' },
  { name: 'Form', type: 'form', about: 'One of your forms' },
  {
    name: 'Coming events',
    type: 'events',
    about: 'Dates of classes and events, always up to date',
  },
]

/** What fits in a newsletter. A file is a button that opens it. */
const newsletterChoices: typeof choices = [
  ...choices.filter(({ type }) => ['richText', 'gallery', 'button'].includes(type)),
  {
    name: 'File',
    type: 'button',
    about: 'A button that opens a PDF or other file',
    props: { label: 'Open the file', href: '' },
  },
  ...choices.filter(({ type }) => type === 'events'),
]
const useChoices = () => (useKind() === 'newsletter' ? newsletterChoices : choices)

/** What fits in a slide. */
const slideChoices = choices.filter((choice) => inSlides.includes(choice.type))

const slide = (): Item => ({
  type: 'slide',
  props: { id: id('slide'), ...defaults(slideFields), blocks: [] },
})

const newBlock = (type: string, props: Record<string, unknown> = {}): Item => ({
  type,
  props: withStyle(type, {
    id: id(type),
    ...defaults(blockDefinitions.find((b) => b.slug === type)!.fields),
    ...starters[type],
    // Three empty slides, side by side.
    ...(type === 'slider' ? { perView: '3', slides: [slide(), slide(), slide()] } : {}),
    ...props,
  }),
})

/** Changes the one item with this id, however deep it is. */
function update(items: Item[], wanted: string, change: (item: Item) => Item): Item[] {
  return items.map((item) => {
    if (item.props.id === wanted) return change(item)
    const inside = ['columns', 'blocks', 'slides'].flatMap((slot) =>
      Array.isArray(item.props[slot]) && item.props[slot][0]?.type
        ? [[slot, update(item.props[slot], wanted, change)]]
        : [],
    )
    return inside.length
      ? { ...item, props: { ...item.props, ...Object.fromEntries(inside) } }
      : item
  })
}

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

/** The list with the item of this id moved one place along, if there is a place for it. */
function moved(items: Item[], wanted: string, by: 1 | -1): Item[] {
  const at = items.findIndex((item) => item.props.id === wanted)
  const to = at + by
  if (at < 0 || to < 0 || to >= items.length) return items
  const next = [...items]
  next.splice(to, 0, ...next.splice(at, 1))
  return next
}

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

const usePuck = createUsePuck()

/** Puts a new item in a column or slide: after the one given, or at the end. */
function useAddBlock() {
  const getPuck = useGetPuck()
  const change = useChange()

  return (box: string, type: string, props?: Record<string, unknown>, after?: string) => {
    const made = newBlock(type, props)
    const container = getPuck().getItemById(box) as unknown as Item
    const blocks: Item[] = [...(container.props.blocks ?? [])]
    const at = blocks.findIndex((b) => b.props.id === after)
    blocks.splice(at < 0 ? blocks.length : at + 1, 0, made)
    change(
      (rows) => update(rows, box, (c) => ({ ...c, props: { ...c.props, blocks } })),
      made.props.id,
    )
  }
}

/** The tiles of what can be added. */
function Tiles({
  options,
  pick,
}: {
  options: typeof choices
  pick: (type: string, props?: Record<string, unknown>) => void
}) {
  return (
    <div className="tiles">
      {options.map(({ name, type, about, props }) => (
        <button key={name} type="button" aria-label={name} onClick={() => pick(type, props)}>
          <strong>{name}</strong>
          <span>{about}</span>
        </button>
      ))}
    </div>
  )
}

/**
 * The button inside a slide or an empty column. Clicking words edits them, so adding more
 * needs somewhere of its own to click. An empty one is all button.
 */
export function AddHere({ box, slide: inSlide }: { box: string; slide?: boolean }) {
  const getPuck = useGetPuck()
  const all = useChoices()
  const add = useAddBlock()
  const [choosing, setChoosing] = useState(false)
  const count = usePuck((puck) => (puck.getItemById(box)?.props as any)?.blocks?.length ?? 0)
  // A column with something in it is added to from the black bar.
  if (!inSlide && count) return null

  return (
    <>
      <button
        type="button"
        ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
        className={count ? 'add-here' : 'add-here empty'}
        aria-label={inSlide ? 'Add to this slide' : 'Add to this box'}
        onClick={(event) => {
          event.stopPropagation()
          // Picked as well, so that the black bar can remove or move it.
          const itemSelector = getPuck().getSelectorForId(box)
          if (itemSelector) getPuck().dispatch({ type: 'setUi', ui: { itemSelector } })
          setChoosing(true)
        }}
      >
        + Add
      </button>
      {choosing && (
        <Chooser close={() => setChoosing(false)}>
          <Tiles
            options={inSlide ? slideChoices : all}
            pick={(type, props) => {
              setChoosing(false)
              add(box, type, props)
            }}
          />
        </Chooser>
      )}
    </>
  )
}

/** The one button on a page with nothing on it. */
export function AddFirstRow() {
  const change = useChange()

  return (
    <div
      className="add"
      ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
    >
      <button type="button" onClick={() => change((rows) => [...rows, row()])}>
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
        <h2>What goes in this box?</h2>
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
  const all = useChoices()
  const change = useChange()
  const { selectedItem: item, getParentById } = getPuck()
  const [choosing, setChoosing] = useState(false)
  const add = useAddBlock()
  if (!item) return null

  const selected = item as unknown as Item
  // What was clicked, then everything it is inside, out to the row.
  const chain = [selected]
  for (let next; (next = getParentById(chain[chain.length - 1].props.id));) {
    chain.push(next as unknown as Item)
  }
  const around = (type: string) => chain.find((each) => each.type === type)
  const inSlide = around('slide')
  const carousel = around('slider')
  const inColumn = around('column')
  // Where new things go.
  const container = inSlide ?? inColumn
  const inRow = around('row')
  // The words or picture that were clicked on, if any.
  const block = ['row', 'column', 'slide'].includes(selected.type) ? undefined : selected
  if (!inRow) return null

  const columns: Item[] = inRow.props.columns ?? []
  const at = columns.findIndex((c) => c.props.id === inColumn?.props.id)
  const changeRow = (next: Item[], pick?: string) =>
    change(
      (rows) => rows.map((r) => (r.props.id === inRow.props.id ? withColumns(r, next) : r)),
      pick,
    )

  const addSlide = () => {
    const made = slide()
    change(
      (rows) =>
        update(rows, carousel!.props.id, (c) => {
          const slides: Item[] = [...(c.props.slides ?? [])]
          const after = slides.findIndex((s) => s.props.id === inSlide?.props.id)
          slides.splice(after < 0 ? slides.length : after + 1, 0, made)
          return { ...c, props: { ...c.props, slides } }
        }),
      made.props.id,
    )
    // It may be further along the line than can be seen.
    setTimeout(() => {
      const page = document.querySelector<HTMLIFrameElement>('#preview-frame')?.contentDocument
      page
        ?.querySelector(`[data-slide="${made.props.id}"]`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, 100)
  }

  const removeSlide = () => {
    change(
      (rows) =>
        update(rows, carousel!.props.id, (c) => ({
          ...c,
          props: {
            ...c.props,
            slides: c.props.slides.filter((s: Item) => s.props.id !== inSlide!.props.id),
          },
        })),
      carousel!.props.id,
    )
  }

  // Nothing but single words, pictures and the like is dragged. The rest is moved from here: a
  // slide or a column that was clicked among its neighbours, and a row or a carousel up and
  // down.
  const movable =
    inSlide ?? (['row', 'column', 'slider'].includes(selected.type) ? selected : undefined)
  const upright = movable?.type === 'row' || movable?.type === 'slider'
  const [list, slot] = inSlide
    ? [carousel, 'slides']
    : movable?.type === 'slider'
      ? [inColumn, 'blocks']
      : [inRow, 'columns']
  // The page's own rows are not inside anything.
  const siblings = (
    movable?.type === 'row'
      ? getPuck().appState.data.content
      : ((movable && list?.props[slot]) ?? [])
  ) as Item[]
  const place = siblings.findIndex((each) => each.props.id === movable?.props.id)
  const move = (by: 1 | -1) =>
    change(
      (rows) =>
        movable!.type === 'row'
          ? moved(rows, movable!.props.id, by)
          : update(rows, list!.props.id, (p) => ({
              ...p,
              props: { ...p.props, [slot]: moved(p.props[slot], movable!.props.id, by) },
            })),
      movable!.props.id,
    )

  // The box that was picked stays picked, so that several can be added one after another.
  const addColumn = (where: number) => {
    const made = column('full', [])
    changeRow([...columns.slice(0, where), made, ...columns.slice(where)], selected.props.id)
  }

  const addRow = (where: 0 | 1) => {
    change((rows) => {
      const at = rows.findIndex((r) => r.props.id === inRow.props.id) + where
      return [...rows.slice(0, at), row(), ...rows.slice(at)]
    }, selected.props.id)
  }

  const action = (label: string, words: string, run: () => void) => (
    <ActionBar.Action label={label} onClick={run}>
      <span className="box-action">{words}</span>
    </ActionBar.Action>
  )

  return (
    <>
      {/* Inside a carousel there are slides to add; rows and columns are the page's. */}
      {!inSlide && (
        <>
          {/* Four columns are as many as a row holds. */}
          {columns.length < 4 && (
            <ActionBar.Group>
              {action('Add a column on the left', '+ Left', () => addColumn(Math.max(at, 0)))}
              {action('Add a column on the right', '+ Right', () =>
                addColumn(at < 0 ? columns.length : at + 1),
              )}
            </ActionBar.Group>
          )}
          <ActionBar.Group>
            {action('Add a row above', '+ Above', () => addRow(0))}
            {action('Add a row below', '+ Below', () => addRow(1))}
          </ActionBar.Group>
        </>
      )}
      {movable && siblings.length > 1 && (
        <ActionBar.Group>
          {place > 0 &&
            action(
              `Move ${movable.type} ${upright ? 'up' : 'left'}`,
              upright ? '↑ Move' : '← Move',
              () => move(-1),
            )}
          {place < siblings.length - 1 &&
            action(
              `Move ${movable.type} ${upright ? 'down' : 'right'}`,
              upright ? '↓ Move' : 'Move →',
              () => move(1),
            )}
        </ActionBar.Group>
      )}
      {carousel && (
        <ActionBar.Group>
          {action('Add a slide', '+ Slide', addSlide)}
          {inSlide && action('Remove slide', '✕ Slide', removeSlide)}
        </ActionBar.Group>
      )}
      {container && (
        <ActionBar.Group>{action('Add', '+ Add', () => setChoosing(true))}</ActionBar.Group>
      )}
      {choosing && container && (
        <Chooser close={() => setChoosing(false)}>
          <Tiles
            options={inSlide ? slideChoices : all}
            pick={(type, props) => {
              setChoosing(false)
              add(container.props.id, type, props, block?.props.id)
            }}
          />
        </Chooser>
      )}
      {!inSlide && inColumn && columns.length > 1 && (
        <ActionBar.Group>
          {action('Remove column', '✕ Column', () => changeRow(columns.filter((_, i) => i !== at)))}
        </ActionBar.Group>
      )}
      {selected.type === 'column' && columns.length === 1 && (
        <ActionBar.Group>
          {action('Remove row', '✕ Row', () =>
            change((rows) => rows.filter((r) => r.props.id !== inRow.props.id)),
          )}
        </ActionBar.Group>
      )}
    </>
  )
}
