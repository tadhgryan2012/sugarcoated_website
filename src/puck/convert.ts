import type { Block, Field } from 'payload'

import { blocks } from '../blocks'
import { rows as rowsField } from '../fields/rows'

/* The page layout as Payload stores it, turned into what Puck edits, and back. */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Values = Record<string, any>
export type Item = { type: string; props: Values }
export type PuckData = { content: Item[]; root: { props: Values } }

// On the server Payload has added its own id and name fields to these, which are not for editing.
const named = (fields: Field[]) =>
  fields.filter(
    (f): f is Field & { name: string } => 'name' in f && !['id', 'blockName'].includes(f.name),
  )
export const rowFields = named(rowsField.fields).filter((f) => f.name !== 'columns')
const columnsField = named(rowsField.fields).find((f) => f.name === 'columns') as {
  fields: Field[]
}
export const columnFields = named(columnsField.fields).filter((f) => f.name !== 'blocks')
export const blockDefinitions: Block[] = blocks

/** Ids that the database made. Others are Puck's own, for items added in the editor. */
const stored = (id: unknown) => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)

let made = 0
const newId = (type: string) => `${type}-new-${Date.now()}-${made++}`

export function defaults(fields: Field[]) {
  return Object.fromEntries(
    named(fields).map((field: any) => {
      if (field.type === 'checkbox') return [field.name, Boolean(field.defaultValue)]
      if (field.type === 'array') return [field.name, []]
      return [field.name, field.defaultValue ?? (/text/.test(field.type) ? '' : null)]
    }),
  )
}

function into(fields: Field[], data: Values): Values {
  const usual = defaults(fields)
  return Object.fromEntries(
    named(fields).map((field: any) => {
      const value = data[field.name]
      if (field.type === 'array') {
        const items = (value ?? []).map((item: Values) => ({
          ...into(field.fields, item),
          ...(item.id ? { id: item.id } : {}),
        }))
        return [field.name, items]
      }
      return [field.name, value ?? usual[field.name]]
    }),
  )
}

function out(fields: Field[], data: Values): Values {
  return Object.fromEntries(
    named(fields).map((field: any) => {
      const value = data[field.name]
      if (field.type === 'array') {
        const items = (value ?? []).map((item: Values) => ({
          ...out(field.fields, item),
          ...(stored(item.id) ? { id: item.id } : {}),
        }))
        return [field.name, items]
      }
      // A picture or form that was chosen is saved as its number.
      if (field.type === 'upload' || field.type === 'relationship') {
        return [field.name, value?.id ?? value ?? null]
      }
      return [field.name, value === '' ? null : (value ?? null)]
    }),
  )
}

const keepId = (id: unknown) => (stored(id) ? { id: id as string } : {})

export function toPuck(rows: readonly Values[] | null | undefined): PuckData {
  const block = ({ blockType, id, ...data }: Values): Item => ({
    type: blockType,
    props: {
      id: id ?? newId(blockType),
      ...into(blocks.find((b) => b.slug === blockType)!.fields, data),
    },
  })
  const column = (data: Values): Item => ({
    type: 'column',
    props: {
      id: data.id ?? newId('column'),
      ...into(columnFields, data),
      blocks: (data.blocks ?? []).map(block),
    },
  })
  const content = (rows ?? []).map((row) => ({
    type: 'row',
    props: {
      id: row.id ?? newId('row'),
      ...into(rowFields, row),
      columns: (row.columns ?? []).map(column),
    },
  }))
  return { content, root: { props: {} } }
}

/** Puts each run of things that are not of the wanted type into a holder of that type. */
function holding(items: Item[], type: string, hold: (strays: Item[]) => Item) {
  const found: Item[] = []
  let strays: Item[] = []
  const flush = () => {
    if (strays.length) found.push(hold(strays))
    strays = []
  }
  for (const item of items) {
    if (item.type === type) {
      flush()
      found.push(item)
    } else strays.push(item)
  }
  flush()
  return found
}

const newColumn = (inside: Item[]): Item => ({
  type: 'column',
  props: { ...defaults(columnFields), blocks: inside },
})

const newRow = (inside: Item[]): Item => ({
  type: 'row',
  props: { ...defaults(rowFields), columns: holding(inside, 'column', newColumn) },
})

export function fromPuck(data: PuckData): Values[] {
  const block = ({ type, props }: Item) => ({
    blockType: type,
    ...keepId(props.id),
    ...out(blocks.find((b) => b.slug === type)!.fields, props),
  })
  return holding(data.content, 'row', newRow).map(({ props }) => ({
    ...keepId(props.id),
    ...out(rowFields, props),
    columns: holding(props.columns ?? [], 'column', newColumn).map(({ props: column }) => ({
      ...keepId(column.id),
      ...out(columnFields, column),
      blocks: (column.blocks ?? []).map(block),
    })),
  }))
}

/** The pieces of text in a formatted text, in reading order. */
export function textRuns(value: any): string[] {
  const found: string[] = []
  const walk = (node: any) => {
    if (node?.type === 'text') found.push(node.text)
    node?.children?.forEach(walk)
  }
  walk(value?.root)
  return found
}

/** A copy in which one piece says something else. */
export function withRun(value: any, index: number, words: string) {
  const copy = structuredClone(value)
  let at = 0
  const walk = (node: any) => {
    if (node?.type === 'text' && at++ === index) node.text = words
    node?.children?.forEach(walk)
  }
  walk(copy.root)
  return copy
}

/** Whether the text is only plain paragraphs, which can be typed in one box. */
export function isPlain(value: any) {
  return (value?.root?.children ?? []).every(
    (p: any) =>
      p.type === 'paragraph' &&
      !p.format &&
      !p.indent &&
      p.children.length <= 1 &&
      p.children.every((t: any) => t.type === 'text' && !t.format && !t.style),
  )
}

export const plainText = (value: any): string =>
  (value?.root?.children ?? []).map((p: any) => p.children[0]?.text ?? '').join('\n')

/** Each line a paragraph. */
export function paragraphs(words: string) {
  const common = { direction: null, format: '' as const, indent: 0, version: 1 }
  return {
    root: {
      ...common,
      type: 'root',
      children: words.split('\n').map((line) => ({
        ...common,
        type: 'paragraph',
        textFormat: 0,
        textStyle: '',
        children: line
          ? [
              {
                type: 'text',
                text: line,
                detail: 0,
                format: 0,
                mode: 'normal',
                style: '',
                version: 1,
              },
            ]
          : [],
      })),
    },
  }
}
