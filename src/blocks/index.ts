import type { Block, Field, Option } from 'payload'

// Style choices are presets only, taken from the site's own design.

const select = (name: string, label: string, options: Option[], defaultValue: string): Field => ({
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
    select(
      'columns',
      'Pictures side by side',
      ['2', '3', '4', '5'].map((value) => ({ label: value, value })),
      '4',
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
    { name: 'note', type: 'text', label: 'Small print above the questions' },
    {
      name: 'fields',
      type: 'array',
      label: 'Questions on the form',
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        { name: 'label', type: 'text', label: 'Question' },
        select(
          'type',
          'Kind of answer',
          [
            { label: 'Short answer', value: 'text' },
            { label: 'First and last name', value: 'name' },
            { label: 'Email address', value: 'email' },
            { label: 'Phone number', value: 'tel' },
            { label: 'Long answer', value: 'textarea' },
            { label: 'Pick from a list', value: 'select' },
            { label: 'Tick box', value: 'checkbox' },
            { label: 'Several tick boxes', value: 'checkboxes' },
            { label: 'Date', value: 'date' },
            { label: 'Number', value: 'number' },
          ],
          'text',
        ),
        { name: 'required', type: 'checkbox', label: 'Must be answered' },
        {
          name: 'options',
          type: 'textarea',
          label: 'Choices',
          admin: {
            description:
              'For "Pick from a list" and "Several tick boxes". Put each choice on its own line.',
          },
        },
        {
          name: 'ticked',
          type: 'checkbox',
          label: 'Already ticked',
          admin: { condition: (_, question) => question?.type === 'checkbox' },
        },
        { name: 'help', type: 'textarea', label: 'Small print under the box' },
        { name: 'placeholder', type: 'text', label: 'Example shown inside the empty box' },
        select(
          'width',
          'Box width',
          [
            { label: 'Full', value: 'full' },
            { label: 'Half, two side by side', value: 'half' },
          ],
          'full',
        ),
      ],
    },
    { name: 'submitLabel', type: 'text', label: 'Words on the send button' },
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
]
