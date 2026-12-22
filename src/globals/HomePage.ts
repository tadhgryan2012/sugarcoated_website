import type { GlobalConfig } from 'payload'

export const HomePage: GlobalConfig = {
  admin: {
    components: {
      elements: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
  },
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
