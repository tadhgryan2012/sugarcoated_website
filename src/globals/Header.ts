import type { Field, GlobalConfig } from 'payload'

const linkFields: Field[] = [
  { name: 'label', type: 'text', required: true },
  { name: 'href', type: 'text', required: true },
]

export const Header: GlobalConfig = {
  admin: {
    group: 'Website',
    components: {
      elements: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
  },
  slug: 'header',
  access: { read: () => true },
  fields: [
    { name: 'phone', type: 'text' },
    {
      name: 'social',
      type: 'group',
      fields: [
        { name: 'facebook', type: 'text' },
        { name: 'instagram', type: 'text' },
        { name: 'login', type: 'text' },
        { name: 'school', type: 'text' },
      ],
    },
    {
      name: 'menu',
      type: 'array',
      fields: [
        ...linkFields,
        { name: 'side', type: 'select', options: ['left', 'right'], required: true },
        { name: 'children', type: 'array', fields: linkFields },
      ],
    },
  ],
}
