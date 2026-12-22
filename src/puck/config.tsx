'use client'

import type { Config, Field as PuckField } from '@puckeditor/core'
import type { Field } from 'payload'
import React from 'react'

import { Block, columnClasses, rowClasses, rowStyle } from '@/components/Rows'

import {
  blockDefinitions,
  columnFields,
  defaults,
  isPlain,
  paragraphs,
  plainText,
  rowFields,
  textRuns,
  withRun,
} from './convert'

/* eslint-disable @typescript-eslint/no-explicit-any */

const text = (label: unknown, fallback: string) => (typeof label === 'string' ? label : fallback)

async function list(collection: 'media' | 'forms', query: string) {
  const field = collection === 'media' ? 'filename' : 'title'
  const where = query ? `&where[${field}][like]=${encodeURIComponent(query)}` : ''
  const response = await fetch(`/api/${collection}?limit=50&depth=0&sort=-createdAt${where}`)
  return (await response.json()).docs
}

const pictures: PuckField = {
  type: 'external',
  showSearch: true,
  fetchList: ({ query }) => list('media', query),
  mapRow: (media: any) => ({
    Picture: media.mimeType?.startsWith('image/') ? (
      <img src={media.url} alt="" width={60} height={45} style={{ objectFit: 'cover' }} />
    ) : (
      'File'
    ),
    Name: media.filename,
  }),
  getItemSummary: (media: any) => media?.filename ?? 'None',
}

const forms: PuckField = {
  type: 'external',
  fetchList: ({ query }) => list('forms', query),
  mapRow: (form: any) => ({ Form: form.title }),
  getItemSummary: (form: any) => form?.title ?? 'None',
}

const box = { width: '100%', padding: 8, font: 'inherit', border: '1px solid #ccc' } as const

/** The words of a formatted text. Changing its formatting is done in the form. */
const words = (label: string): PuckField => ({
  type: 'custom',
  render: ({ value, onChange }) => (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 600, marginBottom: 8 }}>{label}</legend>
      {isPlain(value) ? (
        <textarea
          aria-label={label}
          rows={8}
          style={box}
          value={plainText(value)}
          onChange={(e) => onChange(paragraphs(e.target.value) as never)}
        />
      ) : (
        <>
          <p style={{ margin: '0 0 8px', fontSize: 12 }}>
            One box for each piece. To add lines, links or bold, use the form.
          </p>
          {textRuns(value).map((run, i) => (
            <textarea
              key={i}
              aria-label={`${label}, piece ${i + 1}`}
              rows={Math.min(4, Math.ceil(run.length / 34) || 1)}
              style={{ ...box, marginBottom: 6 }}
              value={run}
              onChange={(e) => onChange(withRun(value, i, e.target.value) as never)}
            />
          ))}
        </>
      )}
    </fieldset>
  ),
})

/** Payload's own description of the fields, so that both editors offer the same things. */
function puckFields(fields: Field[]): Record<string, PuckField> {
  return Object.fromEntries(
    fields.flatMap((field: any): [string, PuckField][] => {
      const label = text(field.label, field.name)
      const made = ((): PuckField | null => {
        switch (field.type) {
          case 'text':
            return { type: 'text' }
          case 'textarea':
            return { type: 'textarea' }
          case 'select':
            return { type: 'select', options: field.options }
          case 'checkbox':
            return {
              type: 'radio',
              options: [
                { label: 'No', value: false },
                { label: 'Yes', value: true },
              ],
            }
          case 'upload':
            return pictures
          case 'relationship':
            return forms
          case 'richText':
            return words(label)
          case 'array':
            return {
              type: 'array',
              arrayFields: puckFields(field.fields),
              defaultItemProps: defaults(field.fields),
              getItemSummary: (item: any, i = 0) =>
                item.title || item.question || item.name || item.caption || `${label} ${i + 1}`,
            }
          default:
            return null
        }
      })()
      return made ? [[field.name, { ...made, label } as PuckField]] : []
    }),
  )
}

const itemComponents = Object.fromEntries(
  blockDefinitions.map((block) => {
    const name = text(block.labels?.singular, block.slug)
    return [
      block.slug,
      {
        label: name,
        fields: puckFields(block.fields),
        defaultProps: defaults(block.fields),
        render: ({ puck: _puck, ...props }: any) => (
          // An item with nothing in it yet is still something to click on.
          <div className="puck-item" data-name={name}>
            <Block block={{ ...props, blockType: block.slug } as never} />
          </div>
        ),
      },
    ]
  }),
)

export const config: Config = {
  root: {
    // The page's title and address are edited in the form.
    fields: {},
    // The class gives the site's own text colours.
    render: ({ children }: any) => (
      <main>
        <div className="rows">{children}</div>
      </main>
    ),
  },
  categories: {
    layout: { title: 'Layout', components: ['row', 'column'] },
    items: { title: 'Items', components: blockDefinitions.map((b) => b.slug) },
  },
  components: {
    row: {
      label: 'Row',
      inline: true,
      fields: {
        ...puckFields(rowFields),
        columns: { type: 'slot', allow: ['column'] },
      },
      defaultProps: {
        ...defaults(rowFields),
        columns: [{ type: 'column', props: { ...defaults(columnFields), blocks: [] } }],
      },
      render: ({ columns: Columns, puck, ...row }: any) => (
        <section ref={puck.dragRef} className={rowClasses(row)} style={rowStyle(row)}>
          <Columns className="row-inner" allow={['column']} />
        </section>
      ),
    },
    column: {
      label: 'Column',
      inline: true,
      fields: {
        ...puckFields(columnFields),
        blocks: { type: 'slot', disallow: ['row', 'column'] },
      },
      defaultProps: { ...defaults(columnFields), blocks: [] },
      render: ({ blocks: Items, puck, ...column }: any) => (
        <div ref={puck.dragRef} className={columnClasses(column)}>
          <Items className="puck-items" disallow={['row', 'column']} />
        </div>
      ),
    },
    ...itemComponents,
  },
}
