import type { CollectionConfig } from 'payload'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: { useAsTitle: 'title' },
  versions: { drafts: true },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    {
      name: 'sections',
      type: 'blocks',
      blocks: [
        { slug: 'text', fields: [{ name: 'heading', type: 'text' }, { name: 'body', type: 'textarea' }] },
        { slug: 'image', fields: [{ name: 'image', type: 'upload', relationTo: 'media', required: true }] },
      ],
    },
  ],
}
