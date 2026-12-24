'use client'

import {
  type Config,
  createUsePuck,
  registerOverlayPortal,
  type Field as PuckField,
  RichTextMenu,
} from '@puckeditor/core'
import type { Field } from 'payload'
import React from 'react'

import { textClass as textClasses } from '@/components/blocks/textClass'
import { carouselLook, slideAlong } from '@/components/blocks/Carousel'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { Block, columnClasses, rowClasses, rowStyle, slideClasses } from '@/components/Rows'

import { AddFirstRow, AddHere } from './add'
import { inCarousels, inColumns, inPage, inRows, inSlides } from './allowed'
import {
  blockDefinitions,
  columnFields,
  defaults,
  fromStyle,
  rowFields,
  slideFields,
  withStyle,
} from './convert'
import { LinkButton } from './LinkButton'
import { CropButton, FileField, PictureField, PicturesField } from './PictureField'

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

const pictures: PuckField = {
  type: 'custom',
  render: ({ value, onChange }) => (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 600, marginBottom: 8 }}>Pictures</legend>
      <PicturesField value={value as never} onChange={onChange as never} />
    </fieldset>
  ),
}

const usePuck = createUsePuck()

/** Space between pictures, offered once there is more than one to space. */
function Spacing({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const many = usePuck((puck) => ((puck.selectedItem?.props as any)?.images?.length ?? 0) > 1)
  if (!many) return null
  return (
    <label style={{ display: 'grid', gap: 8, fontWeight: 600 }}>
      Space between pictures
      <select
        aria-label="Space between pictures"
        style={{ padding: 10, font: 'inherit', fontWeight: 400 }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="none">None</option>
        <option value="small">Small</option>
        <option value="medium">Medium</option>
        <option value="large">Large</option>
      </select>
    </label>
  )
}

const spacing: PuckField = {
  type: 'custom',
  render: ({ value, onChange }) => <Spacing value={value as string} onChange={onChange as never} />,
}

/** A size dragged to taste. */
const sizeField = (
  label: string,
  { min, max, step, unit }: { min: number; max: number; step: number; unit: string },
  usual: number,
  auto?: string,
): PuckField => ({
  type: 'custom',
  render: ({ value, onChange }) => {
    const set = onChange as (value: number | null) => void
    const now = typeof value === 'number' ? value : null
    return (
      <div style={{ display: 'grid', gap: 8 }}>
        <strong>{label}</strong>
        {auto && (
          <label>
            <input
              type="checkbox"
              checked={now === null}
              onChange={(e) => set(e.target.checked ? null : usual)}
            />{' '}
            {auto}
          </label>
        )}
        {(now !== null || !auto) && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="range"
              aria-label={label}
              style={{ flex: 1 }}
              min={min}
              max={max}
              step={step}
              value={now ?? usual}
              onChange={(e) => set(Number(e.target.value))}
            />
            {now ?? usual}
            {unit}
          </label>
        )}
      </div>
    )
  },
})

/**
 * The site's buttons, drawn in the editor where they will be, so that it is laid out the same.
 * The arrows work, to reach slides further along.
 */
function EditorControls({
  carousel,
  per,
  arrows,
  moving,
}: {
  carousel: string
  per: number
  arrows?: string
  moving: boolean
}) {
  const count = usePuck((s) => (s.getItemById(carousel)?.props.slides ?? []).length)
  const none = arrows === 'none'
  // With no buttons on the site there are still arrows here, if some slides are out of view.
  if (count <= per) return null

  const arrow = (by: 1 | -1) => (
    <button
      ref={(element) => void registerOverlayPortal(element, { disableDrag: true })}
      type="button"
      className={by < 0 ? 'carousel-previous' : 'carousel-next'}
      aria-label={by < 0 ? 'Show earlier slides' : 'Show later slides'}
      onClick={(e) =>
        slideAlong(e.currentTarget.closest('.block-carousel')?.querySelector('.carousel-track'), by)
      }
    >
      {by < 0 ? '‹' : '›'}
    </button>
  )
  return (
    <div className={`carousel-controls${none ? ' editor-only' : ''}`}>
      {arrow(-1)}
      {moving && !none && (
        <button type="button" className="carousel-pause" tabIndex={-1}>
          ❚❚
        </button>
      )}
      {arrow(1)}
    </div>
  )
}

const file: PuckField = {
  type: 'custom',
  render: ({ value, onChange }) => (
    <FileField value={value as never} onChange={onChange as never} />
  ),
}

/** The Crop button of a single picture, which needs to know which picture it is. */
function CropPicture({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const media = usePuck((puck) => (puck.selectedItem?.props as any)?.image)
  return media?.url ? <CropButton media={media} value={value} onChange={onChange} /> : null
}

const cropping: PuckField = {
  type: 'custom',
  render: ({ value, onChange }) => (
    <CropPicture value={value as string} onChange={onChange as never} />
  ),
}

const styles: Record<string, { label: string; value: string }[]> = {
  richText: [
    { label: 'Page title', value: '1/heading/normal' },
    { label: 'Heading', value: '2/heading/normal' },
    { label: 'Subheading', value: '3/heading/normal' },
    { label: 'Small heading', value: '3/heading/small' },
    { label: 'Extra large text', value: '/body/xlarge' },
    { label: 'Large text', value: '/body/large' },
    { label: 'Ordinary text', value: '/body/normal' },
    { label: 'Small text', value: '/body/small' },
  ],
}

/** One list in place of size and lettering. A mix that is not in it stays until another is chosen. */
const textStyle = (choices: { label: string; value: string }[]): PuckField => ({
  type: 'custom',
  // Puck draws a second, hidden copy of the panel, so the select is inside its label, not tied by id.
  render: ({ value, onChange }) => (
    <label style={{ display: 'grid', gap: 8, fontWeight: 600 }}>
      Text style
      <select
        aria-label="Text style"
        style={{ padding: 10, font: 'inherit', fontWeight: 400 }}
        value={value as string}
        onChange={(e) => onChange(e.target.value as never)}
      >
        {!choices.some((choice) => choice.value === value) && (
          <option value={value as string}>As it is now</option>
        )}
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  ),
})

function WordsMenu({ editor }: { editor: unknown }) {
  return (
    <RichTextMenu>
      <RichTextMenu.Group>
        <RichTextMenu.Bold />
        <RichTextMenu.Italic />
        <RichTextMenu.Underline />
        <LinkButton editor={editor} />
      </RichTextMenu.Group>
      <RichTextMenu.Group>
        <RichTextMenu.ListSelect />
      </RichTextMenu.Group>
    </RichTextMenu>
  )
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
    // As the link was saved: the editor's own habit is to open every link in a new tab.
    link: { openOnClick: false, HTMLAttributes: { target: null, rel: null, class: null } },
  },
  // No menu of headings: the text style above is the one place to choose how words look.
  renderMenu: ({ editor }) => <WordsMenu editor={editor} />,
  // The same on the black bar over the words.
  renderInlineMenu: ({ editor }) => <WordsMenu editor={editor} />,
}

/** What can be changed on the page. The rest keeps what it has. */
const offered: Record<string, string[]> = {
  row: ['background', 'backgroundImage', 'backgroundFit', 'edge', 'spacing', 'hideOnPhone'],
  column: ['width', 'box', 'hideOnPhone'],
  richText: ['content', 'colour', 'align', 'hideOnPhone'],
  image: ['image', 'crop', 'width', 'align', 'hideOnPhone'],
  slider: ['perView', 'arrows', 'auto', 'height', 'width', 'fill', 'slides', 'hideOnPhone'],
  slide: ['box'],
  button: ['label', 'href', 'file', 'colour', 'align', 'fullWidth', 'small', 'hideOnPhone'],
}

/** Payload's own description of the fields, so that both editors offer the same things. */
function puckFields(fields: Field[], only?: string[]): Record<string, PuckField> {
  return Object.fromEntries(
    fields.flatMap((field: any): [string, PuckField][] => {
      // Lists are named by what is in them.
      const label = text(field.label, text(field.labels?.plural, field.name))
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
            return field.name === 'file' ? file : picture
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
                item.title ||
                item.question ||
                item.name ||
                item.caption ||
                `${text(field.labels?.singular, label)} ${i + 1}`,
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

/** The fields of one kind of item, with the text style after its words. */
function fieldsFor(block: (typeof blockDefinitions)[number]): Record<string, PuckField> {
  const fields = puckFields(block.fields, offered[block.slug])
  // A set of pictures is filled many at a time, not one box after another.
  if (block.slug === 'gallery') {
    const { layout, shape, width, align, hideOnPhone } = fields
    return { images: pictures, gap: spacing, layout, shape, width, align, hideOnPhone }
  }
  if (block.slug === 'image') {
    const { image, ...rest } = fields
    return { image, crop: cropping, ...rest }
  }
  if (block.slug === 'slider') {
    return {
      slides: { type: 'slot', allow: inCarousels },
      perView: fields.perView,
      arrows: fields.arrows,
      auto: fields.auto,
      height: sizeField(
        'Slide height',
        { min: 150, max: 800, step: 10, unit: 'px' },
        350,
        'As high as what is in it',
      ),
      width: sizeField('Carousel width', { min: 30, max: 100, step: 5, unit: '%' }, 100),
      fill: fields.fill,
      hideOnPhone: fields.hideOnPhone,
    }
  }
  const choices = styles[block.slug]
  if (!choices) return fields
  const [first, ...rest] = Object.entries(fields)
  return Object.fromEntries([first, ['style', textStyle(choices)], ...rest])
}

const itemComponents = Object.fromEntries(
  blockDefinitions.map((block) => {
    const names: Record<string, string> = {
      image: 'Picture',
      gallery: 'Pictures',
      slider: 'Carousel',
    }
    const name = names[block.slug] ?? text(block.labels?.singular, block.slug)
    return [
      block.slug,
      {
        label: name,
        // A carousel, and what is in its slides, stay where they are put. They are moved with
        // the buttons on the black bar, so that nothing slips out by accident.
        ...(block.slug === 'slider' ? { permissions: { drag: false } } : {}),
        resolvePermissions: (_data: unknown, { parent, permissions }: any) =>
          parent?.type === 'slide' ? { ...permissions, drag: false } : permissions,
        fields: fieldsFor(block),
        // Size and place are for a picture on its own.
        ...(block.slug === 'gallery'
          ? {
              resolveFields: (data: any, { fields }: any) => {
                if ((data.props.images?.length ?? 0) === 1) {
                  const { layout: _layout, gap: _gap, ...rest } = fields
                  return rest
                }
                const { width: _width, align: _align, ...rest } = fields
                return rest
              },
            }
          : {}),
        defaultProps: withStyle(block.slug, defaults(block.fields)),
        render: ({ puck: _puck, ...picked }: any) => {
          const props = fromStyle(block.slug, picked)
          // In the editor every slide is laid out, so that each can be clicked and filled.
          if (block.slug === 'slider') {
            const Slides = props.slides
            const { className, style } = carouselLook(props)
            return (
              <div className="puck-item" data-name={name}>
                <div
                  className={`${className} editing${props.arrows === 'none' ? ' arrows-inside' : ''}`}
                  style={style}
                >
                  <Slides className="carousel-track" allow={inCarousels} />
                  <EditorControls
                    carousel={props.id}
                    per={Number(props.perView) || 1}
                    arrows={props.arrows}
                    moving={Boolean(props.auto) && props.auto !== 'off'}
                  />
                </div>
              </div>
            )
          }
          return (
            // An item with nothing in it yet is still something to click on.
            <div className="puck-item" data-name={name}>
              {block.slug === 'richText' ? (
                // One box whatever the style, so that the words being typed stay put.
                <div
                  className={`${props.level ? `block-heading level-${props.level}` : 'prose'} ${textClasses(props, 'body')}`}
                  {...(props.level ? { role: 'heading', 'aria-level': Number(props.level) } : {})}
                >
                  {props.content}
                </div>
              ) : (
                <Block block={{ ...props, blockType: block.slug } as never} />
              )}
            </div>
          )
        },
      },
    ]
  }),
)

export const config: Config = {
  root: {
    // The page's title and address are changed under Page settings.
    fields: {
      hint: {
        type: 'custom',
        render: () => <p style={{ margin: 0 }}>Click something on the page to change it.</p>,
      },
    },
    render: ({ puck }: any) => {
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
            <div className="rows">
              <puck.renderDropZone zone="default-zone" allow={inPage} />
            </div>
            <div className="add-first">
              <AddFirstRow />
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
      // Moved with the buttons on the black bar, so that a drag cannot carry a section off.
      permissions: { drag: false },
      fields: {
        ...puckFields(rowFields, offered.row),
        columns: { type: 'slot', allow: inRows },
      },
      defaultProps: { ...defaults(rowFields), columns: [] },
      render: ({ columns: Columns, puck, ...row }: any) => (
        <section ref={puck.dragRef} className={rowClasses(row)} style={rowStyle(row)}>
          <Columns className="row-inner" allow={inRows} />
        </section>
      ),
    },
    column: {
      label: 'Column',
      inline: true,
      // Removed, added and moved from the black bar, which keeps the row in order.
      permissions: { delete: false, duplicate: false, drag: false },
      fields: {
        ...puckFields(columnFields, offered.column),
        blocks: { type: 'slot', allow: inColumns },
      },
      defaultProps: { ...defaults(columnFields), blocks: [] },
      render: ({ blocks: Items, puck, ...column }: any) => (
        <div ref={puck.dragRef} className={columnClasses(column)}>
          <Items className="puck-items" allow={inColumns} />
          <AddHere box={column.id} />
        </div>
      ),
    },
    ...itemComponents,
    slide: {
      label: 'Slide',
      inline: true,
      // Removed and moved from the bar, from anything inside the slide. Never dragged.
      permissions: { delete: false, duplicate: false, drag: false },
      fields: {
        ...puckFields(slideFields, offered.slide),
        blocks: { type: 'slot', allow: inSlides },
      },
      defaultProps: { ...defaults(slideFields), blocks: [] },
      render: ({ blocks: Items, puck, id, box }: any) => (
        <div ref={puck.dragRef} className={slideClasses({ box })} data-slide={id}>
          <Items className="puck-items" allow={inSlides} />
          <AddHere box={id} slide />
        </div>
      ),
    },
  },
}

/* A newsletter is made in the same way, with only what an email can hold. */

const inNewsletters: Record<string, string[]> = {
  row: ['background', 'spacing', 'columns'],
  column: ['width', 'box', 'blocks'],
  richText: ['content', 'style', 'colour', 'align'],
  gallery: ['images', 'gap', 'shape', 'width', 'align'],
  button: ['label', 'href', 'file', 'colour', 'align', 'fullWidth', 'small'],
  events: ['most'],
}
const inEmails = ['none', 'blush', 'pink', 'plum', 'grey', 'silver']

export const newsletterConfig: Config = {
  root: {
    fields: {
      hint: {
        type: 'custom',
        render: () => <p style={{ margin: 0 }}>Click something in the newsletter to change it.</p>,
      },
    },
    render: ({ puck }: any) => (
      <main className="newsletter-page">
        <div className="newsletter-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Sugarcoated by Lisa" />
        </div>
        <div className="rows">
          <puck.renderDropZone zone="default-zone" allow={inPage} />
        </div>
        <div className="add-first">
          <AddFirstRow />
        </div>
        <div className="newsletter-end">
          <p>{['Sugarcoated by Lisa', puck.metadata.footer?.address].filter(Boolean).join(', ')}</p>
          <p>
            You get this because you signed up for news from Sugarcoated by Lisa. We can see whether
            it was opened.
          </p>
          <p>Stop these emails</p>
        </div>
      </main>
    ),
  },
  components: Object.fromEntries(
    Object.entries(inNewsletters).map(([type, wanted]) => {
      const component = config.components[type] as any
      const fields = Object.fromEntries(
        Object.entries(component.fields as Record<string, any>).map(([name, field]) => {
          if (!wanted.includes(name)) return [name, { ...field, visible: false }]
          if (name !== 'background') return [name, field]
          const options = field.options.filter(({ value }: any) => inEmails.includes(value))
          return [name, { ...field, options }]
        }),
      )
      return [type, { ...component, fields }]
    }),
  ),
}
