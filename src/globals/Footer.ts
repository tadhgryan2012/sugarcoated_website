import type { GlobalConfig } from 'payload'

export const Footer: GlobalConfig = {
  admin: {
    group: 'Website',
    components: {
      elements: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
  },
  slug: 'footer',
  access: { read: () => true },
  fields: [
    {
      name: 'blocks',
      type: 'array',
      fields: [
        { name: 'heading', type: 'text' },
        { name: 'body', type: 'textarea' },
      ],
    },
    {
      name: 'quickLinks',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'href', type: 'text', required: true },
      ],
    },
    { name: 'email', type: 'text' },
    { name: 'address', type: 'text' },
  ],
}
