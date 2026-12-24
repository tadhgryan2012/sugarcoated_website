import type { Block, Field, Option } from 'payload'

// Style choices are presets only, taken from the site's own design.

export const select = (
  name: string,
  label: string,
  options: Option[],
  defaultValue: string,
): Field => ({
  name,
  type: 'select',
  label,
  options,
  defaultValue,
})

export const linkField = (label = 'Link'): Field => ({
  name: 'href',
  type: 'text',
  label,
  admin: { description: 'A page on this site, e.g. /contact/, or a full web address' },
})

export const image = (label = 'Picture'): Field => ({
  name: 'image',
  type: 'upload',
  relationTo: 'media',
  label,
})

export const textStyle = (font: 'body' | 'heading'): Field[] => [
  select(
    'size',
    'Text size',
    [
      { label: 'Small', value: 'small' },
      { label: 'Normal', value: 'normal' },
      { label: 'Large', value: 'large' },
      { label: 'Extra large', value: 'xlarge' },
    ],
    'normal',
  ),
  select(
    'font',
    'Lettering style',
    [
      { label: 'Ordinary text', value: 'body' },
      { label: 'Page heading', value: 'heading' },
      { label: 'Card title', value: 'card' },
    ],
    font,
  ),
  select(
    'colour',
    'Text colour',
    [
      { label: 'Usual colour', value: 'default' },
      { label: 'Pink', value: 'pink' },
      { label: 'Rose', value: 'rose' },
      { label: 'Plum', value: 'plum' },
      { label: 'White', value: 'white' },
      { label: 'Dark', value: 'dark' },
      { label: 'Gold', value: 'gold' },
    ],
    'default',
  ),
  select(
    'align',
    'Line up text',
    [
      { label: 'Left', value: 'left' },
      { label: 'Centre', value: 'center' },
      { label: 'Right', value: 'right' },
    ],
    'left',
  ),
]

// How much is trimmed off each side, set with the Crop button in the page editor.
const crop: Field = { name: 'crop', type: 'text', admin: { hidden: true } }

const placeAlign = select(
  'align',
  'Place',
  [
    { label: 'In the middle', value: 'center' },
    { label: 'On the left', value: 'left' },
  ],
  'center',
)

const richText: Block = {
  slug: 'richText',
  interfaceName: 'RichTextBlock',
  labels: { singular: 'Text', plural: 'Text' },
  fields: [
    { name: 'content', type: 'richText', label: 'Text' },
    ...textStyle('body'),
    // Set for words that are a heading of the page, which search engines look for.
    select(
      'level',
      'Heading',
      [
        { label: 'Page title', value: '1' },
        { label: 'Heading', value: '2' },
        { label: 'Smaller heading', value: '3' },
      ],
      undefined as never,
    ),
  ],
}

const picture: Block = {
  slug: 'image',
  interfaceName: 'ImageBlock',
  labels: { singular: 'Picture', plural: 'Pictures' },
  fields: [
    image(),
    crop,
    select(
      'width',
      'Picture size',
      [
        { label: 'Icon', value: 'icon' },
        { label: 'Very small', value: 'tiny' },
        { label: 'Small', value: 'small' },
        { label: 'At most 300 pixels wide or high', value: 'thumb' },
        { label: 'Medium', value: 'medium' },
        { label: 'Full width', value: 'full' },
      ],
      'full',
    ),
    select(
      'shape',
      'Picture shape',
      [
        { label: 'As it is', value: 'natural' },
        { label: 'Round', value: 'round' },
      ],
      'natural',
    ),
    { ...image('Another picture behind this one'), name: 'behind' } as Field,
    placeAlign,
    linkField('Link when the picture is clicked'),
  ],
}

const gallery: Block = {
  slug: 'gallery',
  interfaceName: 'GalleryBlock',
  labels: { singular: 'Picture gallery', plural: 'Picture galleries' },
  fields: [
    {
      name: 'images',
      type: 'array',
      labels: { singular: 'Picture', plural: 'Pictures' },
      fields: [
        image(),
        crop,
        linkField('Link when the picture is clicked'),
        {
          name: 'caption',
          type: 'text',
          label: 'Title',
          admin: { description: 'Shown when the mouse is over the picture' },
        },
        {
          name: 'group',
          type: 'text',
          label: 'Tab',
          admin: {
            description:
              'Pictures with the same words here share a tab above the gallery. Leave empty for no tabs.',
          },
        },
      ],
    },
    // Pictures are arranged by themselves. The old choice of how many across is no longer
    // used; it is kept so that nothing saved is lost.
    {
      ...select(
        'columns',
        'Arrangement',
        ['auto', '2', '3', '4', '5'].map((value) => ({ label: value, value })),
        'auto',
      ),
      admin: { hidden: true },
    } as Field,
    select(
      'gap',
      'Space between pictures',
      [
        { label: 'None', value: 'none' },
        { label: 'Small', value: 'small' },
        { label: 'Medium', value: 'medium' },
        { label: 'Large', value: 'large' },
      ],
      'small',
    ),
    select(
      'shape',
      'Picture shape',
      [
        { label: 'As they are', value: 'natural' },
        { label: 'All square', value: 'square' },
        { label: 'All tall', value: 'tall' },
        { label: 'All wide', value: 'wide' },
        { label: 'Round', value: 'round' },
      ],
      'natural',
    ),
    select(
      'layout',
      'Arrangement',
      [
        { label: 'Fitted rows', value: 'rows' },
        { label: 'Large, in columns', value: 'columns' },
      ],
      'rows',
    ),
    // The size and place of a picture on its own.
    select(
      'width',
      'Picture size',
      [
        { label: 'As it fits', value: 'auto' },
        { label: 'Full width', value: 'full' },
        { label: 'Medium', value: 'medium' },
        { label: 'At most 300 pixels wide or high', value: 'thumb' },
        { label: 'Small', value: 'small' },
        { label: 'Very small', value: 'tiny' },
        { label: 'Icon', value: 'icon' },
      ],
      'auto',
    ),
    placeAlign,
  ],
}

const button: Block = {
  slug: 'button',
  interfaceName: 'ButtonBlock',
  labels: { singular: 'Button', plural: 'Buttons' },
  fields: [
    { name: 'label', type: 'text', label: 'Words on the button' },
    linkField(),
    {
      name: 'file',
      type: 'upload',
      relationTo: 'media',
      label: 'Or a file to open',
      admin: {
        description:
          'For example a PDF. Used instead of the link. Every uploaded file is public and listed to anyone: do not add files you sell or members-only files.',
      },
    },
    select(
      'colour',
      'Button colour',
      [
        { label: 'Pink', value: 'pink' },
        { label: 'Blush', value: 'blush' },
      ],
      'pink',
    ),
    placeAlign,
    { name: 'fullWidth', type: 'checkbox', label: 'As wide as the column' },
    { name: 'small', type: 'checkbox', label: 'Smaller words' },
  ],
}

const faq: Block = {
  slug: 'faq',
  interfaceName: 'FaqBlock',
  labels: { singular: 'Questions and answers', plural: 'Questions and answers' },
  fields: [
    {
      name: 'items',
      type: 'array',
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        { name: 'question', type: 'text', label: 'Question' },
        { name: 'answer', type: 'textarea', label: 'Answer' },
        {
          name: 'images',
          type: 'array',
          label: 'Pictures under the answer',
          labels: { singular: 'Picture', plural: 'Pictures' },
          fields: [image()],
        },
      ],
    },
  ],
}

const form: Block = {
  slug: 'form',
  interfaceName: 'FormBlock',
  labels: { singular: 'Form', plural: 'Forms' },
  fields: [
    {
      name: 'form',
      type: 'relationship',
      relationTo: 'forms',
      required: true,
      label: 'Which form',
      admin: { description: 'Forms are made and edited under Forms in the menu' },
    },
    select(
      'width',
      'Form width',
      [
        { label: 'As wide as the column', value: 'full' },
        { label: 'Narrower, in the middle', value: 'narrow' },
      ],
      'full',
    ),
  ],
}

const events: Block = {
  slug: 'events',
  interfaceName: 'EventsBlock',
  labels: { singular: 'Coming events', plural: 'Coming events' },
  fields: [
    select(
      'most',
      'How many to show',
      [
        { label: 'All of them', value: 'all' },
        { label: 'The next 3', value: '3' },
        { label: 'The next 6', value: '6' },
      ],
      'all',
    ),
  ],
}

export const hideOnPhone: Field = {
  name: 'hideOnPhone',
  type: 'checkbox',
  label: 'Hide on phones',
}

const single: Block[] = [richText, picture, gallery, button, faq, form, events].map((block) => ({
  ...block,
  fields: [...block.fields, hideOnPhone],
}))

/** What a slide of a carousel can hold. */
const inSlide = single.filter((block) => ['richText', 'gallery', 'button'].includes(block.slug))

const slider: Block = {
  slug: 'slider',
  interfaceName: 'SliderBlock',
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
        select(
          'box',
          'Box around this slide',
          [
            { label: 'None', value: 'none' },
            { label: 'Pink with a white border', value: 'pink' },
            { label: 'White with a shadow', value: 'white' },
          ],
          'none',
        ),
        {
          name: 'blocks',
          type: 'blocks',
          label: 'In this slide',
          blocks: inSlide,
        },
      ],
    },
    hideOnPhone,
  ],
}

export const blocks: Block[] = [...single, slider]
