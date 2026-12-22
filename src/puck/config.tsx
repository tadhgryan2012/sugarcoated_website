'use client'

import type { Config, Field as PuckField } from '@puckeditor/core'
import type { Field } from 'payload'
import React from 'react'

import { textClass as textClasses } from '@/components/blocks/textClass'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { Block, columnClasses, rowClasses, rowStyle } from '@/components/Rows'

import { AddRow, AddToColumn } from './add'
import { blockDefinitions, columnFields, defaults, rowFields } from './convert'
import { PictureField } from './PictureField'

/* eslint-disable @typescript-eslint/no-explicit-any */

const text = (label: unknown, fallback: string) => (typeof label === 'string' ? label : fallback)

const forms: PuckField = {
  type: 'external',
  fetchList: async () => (await (await fetch('/api/forms?limit=50&depth=0')).json()).docs,
  mapRow: (form: any) => ({ Form: form.title }),
  getItemSummary: (form: any) => form?.title ?? 'None',
}

const picture: PuckField = {
  type: 'custom',
  render: ({ value, onChange, field }) => (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 600, marginBottom: 8 }}>{field.label}</legend>
      <PictureField value={value as never} onChange={onChange as never} />
    </fieldset>
  ),
}

// Typed straight onto the page, with only what the site's own text uses.
const writing: PuckField = {
  type: 'richtext',
  contentEditable: true,
  options: {
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    textAlign: false,
    heading: { levels: [2, 3] },
  },
}

/** What can be changed on the page. The rest keeps what it has. */
const offered: Record<string, string[]> = {
  row: ['background', 'backgroundImage', 'spacing'],
  column: ['width', 'box'],
  heading: ['text', 'size', 'font', 'colour', 'align'],
  richText: ['content', 'size', 'font', 'colour', 'align'],
  image: ['image', 'width', 'align'],
  button: ['label', 'href', 'colour'],
}

/** Payload's own description of the fields, so that both editors offer the same things. */
function puckFields(fields: Field[], only?: string[]): Record<string, PuckField> {
  return Object.fromEntries(
    fields.flatMap((field: any): [string, PuckField][] => {
      const label = text(field.label, field.name)
      const made = ((): PuckField | null => {
        switch (field.type) {
          case 'text':
            return { type: 'text' }
          case 'textarea':
            // Headings are typed onto the page too.
            return { type: 'textarea', contentEditable: field.name === 'text' && !!only }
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
            return picture
          case 'relationship':
            return forms
          case 'richText':
            return writing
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
      const visible = !only || only.includes(field.name)
      return made ? [[field.name, { ...made, label, visible } as PuckField]] : []
    }),
  )
}

const itemComponents = Object.fromEntries(
  blockDefinitions.map((block) => {
    const name = block.slug === 'image' ? 'Picture' : text(block.labels?.singular, block.slug)
    return [
      block.slug,
      {
        label: name,
        fields: puckFields(block.fields, offered[block.slug]),
        defaultProps: defaults(block.fields),
        render: ({ puck: _puck, ...props }: any) => (
          // An item with nothing in it yet is still something to click on.
          <div className="puck-item" data-name={name}>
            {block.slug === 'richText' ? (
              <div className={`prose ${textClasses(props, 'body')}`}>{props.content}</div>
            ) : (
              <Block block={{ ...props, blockType: block.slug } as never} />
            )}
          </div>
        ),
      },
    ]
  }),
)

export const config: Config = {
  root: {
    // The page's title and address are changed under Page settings.
    fields: {},
    render: ({ children, puck }: any) => {
      const { header, footer, plain } = puck.metadata
      return (
        <>
          {/* Changed under Header and Footer, so they cannot be clicked here. */}
          {!plain && (
            <div className="not-here">
              <Header data={header} />
            </div>
          )}
          <main className={plain ? 'plain-page' : undefined}>
            <div className="rows">{children}</div>
            <div className="add-first">
              <AddRow />
            </div>
          </main>
          {!plain && (
            <div className="not-here">
              <Footer data={footer} header={header} />
            </div>
          )}
        </>
      )
    },
  },
  components: {
    row: {
      label: 'Row',
      inline: true,
      fields: {
        ...puckFields(rowFields, offered.row),
        columns: { type: 'slot', allow: ['column'] },
      },
      defaultProps: { ...defaults(rowFields), columns: [] },
      render: ({ columns: Columns, puck, ...row }: any) => (
        <section ref={puck.dragRef} className={rowClasses(row)} style={rowStyle(row)}>
          <Columns className="row-inner" allow={['column']} />
          <div className="row-end">
            <AddRow after={row.id} />
          </div>
        </section>
      ),
    },
    column: {
      label: 'Column',
      inline: true,
      fields: {
        ...puckFields(columnFields, offered.column),
        blocks: { type: 'slot', disallow: ['row', 'column'] },
      },
      defaultProps: { ...defaults(columnFields), blocks: [] },
      render: ({ blocks: Items, puck, ...column }: any) => (
        <div ref={puck.dragRef} className={columnClasses(column)}>
          <Items className="puck-items" disallow={['row', 'column']} />
          <div className="column-end">
            <AddToColumn column={column.id} />
          </div>
        </div>
      ),
    },
    ...itemComponents,
  },
}
