import type { CollectionConfig } from 'payload'

export const Products: CollectionConfig = {
  slug: 'products',
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'price', 'stock'] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'price', type: 'number', required: true, min: 0.5, admin: { description: 'In euro, e.g. 8.50' } },
    { name: 'stock', type: 'number', min: 0, admin: { description: 'Leave empty for unlimited' } },
    { name: 'image', type: 'upload', relationTo: 'media' },
  ],
}
