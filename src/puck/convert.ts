import type { Block, Field } from 'payload'

import { blocks } from '../blocks'
import { rows as rowsField } from '../fields/rows'
import { htmlToLexical, lexicalToHtml } from './richText'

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

const slidesField = named(blocks.find((b) => b.slug === 'slider')!.fields).find(
  (f) => f.name === 'slides',
) as unknown as { fields: Field[] }
export const slideFields = named(slidesField.fields).filter((f) => f.name !== 'blocks')

/** The fields of a kind of item, without the slides of a carousel. */
const ownFields = (type: string) =>
  named(blocks.find((b) => b.slug === type)!.fields).filter((f) => f.name !== 'slides')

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
    named(fields).flatMap((field: any): [string, unknown][] => {
      const value = data[field.name]
      // Formatted text is edited as HTML. The original is kept for if it is not changed.
      if (field.type === 'richText') {
        return [
          [field.name, lexicalToHtml(value)],
          [`_${field.name}`, value ?? null],
        ]
      }
      if (field.type === 'array') {
        const items = (value ?? []).map((item: Values) => ({
          ...into(field.fields, item),
          ...(item.id ? { id: item.id } : {}),
        }))
        return [[field.name, items]]
      }
      return [[field.name, value ?? usual[field.name]]]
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
      if (field.type === 'richText') {
        const original = data[`_${field.name}`]
        const html: string = typeof value === 'string' ? value : ''
        const same = lexicalToHtml(htmlToLexical(html)) === lexicalToHtml(original)
        if (original && same) return [field.name, original]
        return [field.name, html && html !== '<p></p>' ? htmlToLexical(html) : null]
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

/*
 * Size and lettering are one choice on the page: "Text style". Whether the words are a heading,
 * and how important a one, is part of it, since that sets their usual size.
 */
const styled: Record<string, string[]> = {
  richText: ['level', 'font', 'size'],
}

export function withStyle(type: string, props: Values): Values {
  const parts = styled[type]
  return parts ? { ...props, style: parts.map((part) => props[part]).join('/') } : props
}

export function fromStyle(type: string, props: Values): Values {
  const parts = styled[type]
  if (!parts || !props.style) return props
  const chosen = String(props.style).split('/')
  return { ...props, ...Object.fromEntries(parts.map((part, i) => [part, chosen[i] || null])) }
}

export function toPuck(rows: readonly Values[] | null | undefined): PuckData {
  const block = ({ blockType, id, ...data }: Values): Item => ({
    type: blockType,
    props: withStyle(blockType, {
      id: id ?? newId(blockType),
      ...into(ownFields(blockType), data),
      // Slides hold items of their own, which are edited on the page like any others.
      ...(blockType === 'slider' ? { slides: (data.slides ?? []).map(slide) } : {}),
    }),
  })
  const slide = (data: Values): Item => ({
    type: 'slide',
    props: {
      id: data.id ?? newId('slide'),
      ...into(slideFields, data),
      blocks: (data.blocks ?? []).map(block),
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
  const block = ({ type, props }: Item): Values => ({
    blockType: type,
    ...keepId(props.id),
    ...out(ownFields(type), fromStyle(type, props)),
    ...(type === 'slider' ? { slides: (props.slides ?? []).map(slide) } : {}),
  })
  const slide = ({ props }: Item): Values => ({
    ...keepId(props.id),
    ...out(slideFields, props),
    blocks: (props.blocks ?? []).map(block),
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
