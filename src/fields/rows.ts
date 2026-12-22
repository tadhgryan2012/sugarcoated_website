import type { ArrayField } from 'payload'

import { blocks } from '../blocks'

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
      label: 'Background picture size',
      defaultValue: 'cover',
      options: [
        { label: 'Fill the row', value: 'cover' },
        { label: 'Show all of it, with a hint of pink', value: 'whole' },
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
      name: 'width',
      type: 'select',
      label: 'Row width',
      defaultValue: 'normal',
      options: [
        { label: 'Normal', value: 'normal' },
        { label: 'A little wider', value: 'wide' },
        { label: 'A little narrower', value: 'narrow' },
      ],
    },
    {
      name: 'edge',
      type: 'select',
      label: 'Upper edge',
      defaultValue: 'none',
      options: [
        { label: 'Straight', value: 'none' },
        { label: 'Zigzag', value: 'zigzag' },
        { label: 'Clouds', value: 'clouds' },
      ],
      admin: { condition: (_, row) => Boolean(row?.background && row.background !== 'none') },
    },
    {
      name: 'align',
      type: 'select',
      label: 'Line up columns',
      defaultValue: 'middle',
      options: [
        { label: 'By their middle', value: 'middle' },
        { label: 'By their top', value: 'top' },
      ],
    },
    {
      name: 'reverseOnPhone',
      type: 'checkbox',
      label: 'Show the last column first on phones',
    },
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
          ],
        },
        { name: 'hideOnPhone', type: 'checkbox', label: 'Hide on phones' },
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
