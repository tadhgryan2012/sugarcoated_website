import type { GlobalConfig } from 'payload'

import { linkFields, rowLabel } from './Header'

export const Footer: GlobalConfig = {
  admin: {
    components: {
      elements: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
  },
  slug: 'footer',
  label: 'Footer',
  access: { read: () => true },
  fields: [
    {
      name: 'blocks',
      type: 'array',
      label: 'Pieces of text',
      labels: { singular: 'Text', plural: 'Texts' },
      admin: { components: { RowLabel: rowLabel } },
      fields: [
        { name: 'heading', type: 'text', label: 'Heading' },
        { name: 'body', type: 'textarea', label: 'Text' },
      ],
    },
    {
      name: 'quickLinks',
      type: 'array',
      label: 'Quick links',
      labels: { singular: 'Link', plural: 'Links' },
      admin: { components: { RowLabel: rowLabel } },
      fields: linkFields,
    },
    { name: 'email', type: 'text', label: 'Email address' },
    { name: 'address', type: 'text', label: 'Address' },
  ],
}
