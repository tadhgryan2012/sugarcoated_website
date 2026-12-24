import type { Block, Field, GlobalConfig } from 'payload'

import { blocks, select, linkField, image, textStyle } from '../blocks'

/*
 * Blocks the site no longer has, as they were. Only the upgrade of an older database uses them,
 * to read what it holds.
 */

const heading: Block = {
  slug: 'heading',
  labels: { singular: 'Heading', plural: 'Headings' },
  fields: [
    { name: 'text', type: 'textarea', label: 'Heading words' },
    select(
      'level',
      'Importance',
      [
        { label: 'Main page heading', value: '1' },
        { label: 'Section heading', value: '2' },
        { label: 'Smaller heading', value: '3' },
      ],
      '2',
    ),
    ...textStyle('heading'),
    { name: 'smallOnPhone', type: 'checkbox', label: 'Smaller on phones' },
    { name: 'hideOnPhone', type: 'checkbox', label: 'Hide on phones' },
  ],
}

/** Settings that were dropped. Without them here, the database would ask before losing them. */
export const oldRowFields: Field[] = [
  select('width', 'Row width', ['normal', 'wide', 'narrow'], 'normal'),
  select('align', 'Line up columns', ['middle', 'top'], 'middle'),
  { name: 'reverseOnPhone', type: 'checkbox' },
]
export const oldTextFields: Field[] = [
  select('bullets', 'Lists', ['dots', 'arrows', 'arrowsInline'], 'dots'),
  { name: 'spacedList', type: 'checkbox' },
  { name: 'indent', type: 'checkbox' },
  { name: 'smallOnPhone', type: 'checkbox' },
]

const features: Block = {
  slug: 'features',
  // interfaceName: 'FeaturesBlock',
  labels: { singular: 'Feature boxes', plural: 'Feature boxes' },
  fields: [
    select(
      'style',
      'Look',
      [
        { label: 'Plain', value: 'plain' },
        { label: 'Pink boxes with a white border', value: 'boxes' },
        { label: 'Carousel (now shown as cards)', value: 'carousel' },
      ],
      'plain',
    ),
    {
      name: 'items',
      type: 'array',
      labels: { singular: 'Box', plural: 'Boxes' },
      fields: [
        image(),
        { name: 'title', type: 'textarea', label: 'Title' },
        { name: 'text', type: 'textarea', label: 'Text' },
        linkField(),
      ],
    },
  ],
}

const testimonials: Block = {
  slug: 'testimonials',
  // interfaceName: 'TestimonialsBlock',
  labels: { singular: 'Customer comments', plural: 'Customer comments' },
  fields: [
    {
      name: 'items',
      type: 'array',
      labels: { singular: 'Comment', plural: 'Comments' },
      fields: [
        { name: 'quote', type: 'textarea', label: 'What they said' },
        { name: 'name', type: 'text', label: 'Their name' },
      ],
    },
  ],
}

const table: Block = {
  slug: 'table',
  // interfaceName: 'TableBlock',
  labels: { singular: 'Table', plural: 'Tables' },
  fields: [
    {
      name: 'rows',
      type: 'array',
      labels: { singular: 'Line', plural: 'Lines' },
      fields: [
        {
          name: 'cells',
          type: 'textarea',
          label: 'Words in this line of the table',
          admin: { description: 'Put the words for each column on their own line' },
        },
      ],
    },
  ],
}

const carousel: Block = {
  slug: 'carousel',
  // interfaceName: 'CarouselBlock',
  labels: { singular: 'Carousel', plural: 'Carousels' },
  fields: [
    select(
      'perView',
      'How many on the screen',
      ['1', '2', '3', '4', '5'].map((value) => ({ label: value, value })),
      '1',
    ),
    select(
      'arrows',
      'Buttons',
      [
        { label: 'Below the slides', value: 'below' },
        { label: 'On the slides', value: 'inside' },
        { label: 'No buttons', value: 'none' },
      ],
      'below',
    ),
    select(
      'auto',
      'Move by itself',
      [
        { label: 'No', value: 'off' },
        { label: 'Slowly', value: 'slow' },
        { label: 'Normally', value: 'normal' },
        { label: 'Quickly', value: 'fast' },
      ],
      'normal',
    ),
    // Left empty, a slide is as high as what is in it.
    { name: 'height', type: 'number', label: 'Slide height' },
    { name: 'width', type: 'number', label: 'Carousel width', defaultValue: 100 },
    { name: 'fill', type: 'checkbox', label: 'Pictures fill the slide (trims their edges)' },
    {
      name: 'slides',
      type: 'array',
      labels: { singular: 'Slide', plural: 'Slides' },
      fields: [
        {
          name: 'blocks',
          type: 'blocks',
          label: 'In this slide',
          blocks: [
            ...blocks.filter((b) => ['richText', 'image', 'gallery', 'button'].includes(b.slug)),
            heading,
            features,
          ],
        },
      ],
    },
  ],
}

export const retired: Block[] = [heading, features, testimonials, table, carousel]

/** The home page as a form of its own. */
export const oldHomePage: GlobalConfig = {
  slug: 'home-page',
  access: { read: () => true },
  fields: [
    {
      name: 'intro',
      type: 'group',
      fields: [
        { name: 'headingTop', type: 'text' },
        { name: 'headingBottom', type: 'text' },
        { name: 'body', type: 'textarea' },
        { name: 'buttonLabel', type: 'text' },
        { name: 'buttonHref', type: 'text' },
        { name: 'image', type: 'upload', relationTo: 'media' },
      ],
    },
    {
      name: 'cards',
      type: 'array',
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media' },
        { name: 'title', type: 'text', required: true },
        { name: 'text', type: 'textarea' },
        { name: 'href', type: 'text' },
      ],
    },
    {
      name: 'testimonials',
      type: 'array',
      fields: [
        { name: 'quote', type: 'textarea', required: true },
        { name: 'name', type: 'text', required: true },
      ],
    },
  ],
}
