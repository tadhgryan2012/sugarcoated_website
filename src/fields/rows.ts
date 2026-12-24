import type { ArrayField } from 'payload'

import { blocks, hideOnPhone } from '../blocks'

/** The layout of a page, or of a post that has more than text. */
export const rows: ArrayField = {
  name: 'rows',
  type: 'array',
  label: 'Page layout',
  labels: { singular: 'Row', plural: 'Rows' },
  admin: { description: 'Rows run down the page. Each row holds one to four columns.' },
  fields: [
    {
      name: 'background',
      type: 'select',
      label: 'Background',
      defaultValue: 'none',
      options: [
        { label: 'None', value: 'none' },
        { label: 'Blush', value: 'blush' },
        { label: 'Pink', value: 'pink' },
        { label: 'Plum', value: 'plum' },
        { label: 'Light grey', value: 'grey' },
        { label: 'Darker grey', value: 'silver' },
        { label: 'Picture', value: 'image' },
        { label: 'Sprinkles', value: 'sprinkles' },
      ],
    },
    {
      name: 'backgroundImage',
      type: 'upload',
      relationTo: 'media',
      label: 'Background picture',
      admin: { condition: (_, row) => row?.background === 'image' },
    },
    {
      name: 'backgroundFit',
      type: 'select',
      label: 'Background picture shown',
      defaultValue: 'cover',
      options: [
        { label: 'Fill the row', value: 'cover' },
        { label: 'The whole picture', value: 'whole' },
      ],
      admin: { condition: (_, row) => row?.background === 'image' },
    },
    {
      name: 'spacing',
      type: 'select',
      label: 'Space above and below',
      defaultValue: 'normal',
      options: [
        { label: 'None', value: 'none' },
        { label: 'Normal', value: 'normal' },
        { label: 'Large', value: 'large' },
        { label: 'Large above only', value: 'largeAbove' },
        { label: 'Large below only', value: 'largeBelow' },
      ],
    },
    {
      name: 'edge',
      type: 'select',
      label: 'Border style',
      defaultValue: 'none',
      options: [
        { label: 'Straight', value: 'none' },
        { label: 'Zigzag', value: 'zigzag' },
        { label: 'Clouds', value: 'clouds' },
      ],
      admin: { condition: (_, row) => Boolean(row?.background && row.background !== 'none') },
    },
    hideOnPhone,
    {
      name: 'columns',
      type: 'array',
      label: 'Columns',
      labels: { singular: 'Column', plural: 'Columns' },
      required: true,
      minRows: 1,
      maxRows: 4,
      admin: { description: 'Side by side on a computer, one under another on a phone' },
      fields: [
        {
          name: 'width',
          type: 'select',
          label: 'Column width',
          defaultValue: 'full',
          options: [
            { label: 'Quarter', value: 'quarter' },
            { label: 'Third', value: 'third' },
            { label: 'Half', value: 'half' },
            { label: 'Two thirds', value: 'twoThirds' },
            { label: 'Three quarters', value: 'threeQuarters' },
            { label: 'Full', value: 'full' },
          ],
        },
        {
          name: 'box',
          type: 'select',
          label: 'Box around this column',
          defaultValue: 'none',
          options: [
            { label: 'None', value: 'none' },
            { label: 'Pink with a white border', value: 'pink' },
            { label: 'White with a shadow', value: 'white' },
            { label: 'Card, with the picture to its edges', value: 'card' },
          ],
        },
        hideOnPhone,
        {
          name: 'blocks',
          type: 'blocks',
          label: 'Contents',
          labels: { singular: 'Item', plural: 'Items' },
          blocks,
        },
      ],
    },
  ],
}
