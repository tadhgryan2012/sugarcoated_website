import type { Field, GlobalConfig } from 'payload'

export const rowLabel = '/components/admin/orders/RowLabel#RowLabel'

export const linkFields: Field[] = [
  { name: 'label', type: 'text', required: true, label: 'Words' },
  {
    name: 'href',
    type: 'text',
    required: true,
    label: 'Goes to',
    admin: { description: 'A page of yours, e.g. /weddings, or a full web address' },
  },
]

export const Header: GlobalConfig = {
  admin: {
    components: {
      elements: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
  },
  slug: 'header',
  label: 'Menu and footer',
  access: { read: () => true },
  fields: [
    { name: 'phone', type: 'text', label: 'Phone number' },
    {
      name: 'social',
      type: 'group',
      label: 'Round buttons at the top',
      admin: { description: 'The web address each one opens' },
      fields: [
        { name: 'facebook', type: 'text', label: 'Facebook' },
        { name: 'instagram', type: 'text', label: 'Instagram' },
        { name: 'login', type: 'text', label: 'Login (the person)' },
        { name: 'school', type: 'text', label: 'Cake school (the cake)' },
      ],
    },
    {
      name: 'menu',
      type: 'array',
      label: 'Menu',
      labels: { singular: 'Menu item', plural: 'Menu items' },
      admin: { components: { RowLabel: rowLabel } },
      fields: [
        ...linkFields,
        {
          name: 'side',
          type: 'select',
          label: 'Side of the logo',
          options: [
            { label: 'Left', value: 'left' },
            { label: 'Right', value: 'right' },
          ],
          required: true,
        },
        {
          name: 'children',
          type: 'array',
          label: 'Items that drop down from it',
          labels: { singular: 'Item', plural: 'Items' },
          admin: { components: { RowLabel: rowLabel } },
          fields: linkFields,
        },
      ],
    },
  ],
}
