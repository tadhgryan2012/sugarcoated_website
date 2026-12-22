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

const linkField = (label = 'Link'): Field => ({
  name: 'href',
  type: 'text',
  label,
  admin: { description: 'A page on this site, e.g. /contact/, or a full web address' },
})

const image = (label = 'Picture'): Field => ({
  name: 'image',
  type: 'upload',
  relationTo: 'media',
  label,
})

const textStyle = (font: 'body' | 'heading'): Field[] => [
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

const heading: Block = {
  slug: 'heading',
  interfaceName: 'HeadingBlock',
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
  ],
}

const richText: Block = {
  slug: 'richText',
  interfaceName: 'RichTextBlock',
  labels: { singular: 'Text', plural: 'Text' },
  fields: [
    { name: 'content', type: 'richText', label: 'Text' },
    ...textStyle('body'),
    select(
      'bullets',
      'Lists',
      [
        { label: 'Dots', value: 'dots' },
        { label: 'Arrows', value: 'arrows' },
        { label: 'Arrows, side by side', value: 'arrowsInline' },
      ],
      'dots',
    ),
    { name: 'spacedList', type: 'checkbox', label: 'Space between the lines of a list' },
    { name: 'indent', type: 'checkbox', label: 'Wide margins on computers' },
    { name: 'smallOnPhone', type: 'checkbox', label: 'Smaller on phones' },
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
      ],
      'natural',
    ),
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

const features: Block = {
  slug: 'features',
  interfaceName: 'FeaturesBlock',
  labels: { singular: 'Feature boxes', plural: 'Feature boxes' },
  fields: [
    select(
      'style',
      'Look',
      [
        { label: 'Plain', value: 'plain' },
        { label: 'Pink boxes with a white border', value: 'boxes' },
        // Carousels are their own thing now. The value stays so that nothing saved breaks.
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

const testimonials: Block = {
  slug: 'testimonials',
  interfaceName: 'TestimonialsBlock',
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

const table: Block = {
  slug: 'table',
  interfaceName: 'TableBlock',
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
  interfaceName: 'CarouselBlock',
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
          blocks: [heading, richText, picture, gallery, features, button],
        },
      ],
    },
  ],
}

export const blocks: Block[] = [
  heading,
  richText,
  picture,
  gallery,
  button,
  features,
  faq,
  testimonials,
  form,
  table,
  carousel,
]
