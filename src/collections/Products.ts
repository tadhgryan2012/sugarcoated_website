import type { CollectionConfig } from 'payload'

import { copySlug, validateProductSlug } from '../lib/content'
import { hideFromSearch } from '../fields/hideFromSearch'
import { seedKey } from '../lib/seedKey'
import { shopSections } from '../lib/shop'

export const Products: CollectionConfig = {
  slug: 'products',
  admin: {
    group: 'Orders',
    components: {
      edit: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
    useAsTitle: 'name',
    defaultColumns: ['name', 'price', 'stock'],
  },
  access: { read: () => true },
  fields: [
    seedKey,
    hideFromSearch,
    { name: 'name', type: 'text', required: true, label: 'Product name' },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      label: 'Web address',
      admin: { description: 'What comes after /product/, e.g. gift-card' },
      // Stored as nothing when left empty, so two empty addresses do not count as the same one.
      hooks: {
        beforeValidate: [({ value }) => (value === '' ? null : value)],
        beforeDuplicate: [copySlug],
      },
      validate: validateProductSlug,
    },
    { name: 'description', type: 'textarea', label: 'Short description' },
    {
      name: 'price',
      type: 'number',
      min: 0.5,
      label: 'Price',
      admin: { description: 'In euro, e.g. 8.50. Leave empty to show no Buy button.' },
    },
    {
      name: 'stock',
      type: 'number',
      min: 0,
      label: 'Number in stock',
      admin: { description: 'Leave empty for unlimited' },
    },
    {
      name: 'categories',
      type: 'select',
      hasMany: true,
      label: 'Shop sections',
      options: Object.entries(shopSections).map(([value, label]) => ({ label, value })),
    },
    {
      name: 'position',
      type: 'number',
      label: 'Place in the shop',
      admin: { description: '1 comes first. Products without a number come last, newest first.' },
    },
    { name: 'image', type: 'upload', relationTo: 'media', label: 'Main picture' },
    {
      name: 'gallery',
      type: 'array',
      label: 'More pictures',
      labels: { singular: 'Picture', plural: 'Pictures' },
      fields: [{ name: 'image', type: 'upload', relationTo: 'media', label: 'Picture' }],
    },
    {
      name: 'details',
      type: 'richText',
      label: 'Full description',
      admin: {
        description:
          'Shown beside the pictures. To show a price without a Buy button, leave Price empty and start with a line that has only the price, e.g. €25.00',
      },
    },
    {
      name: 'moreDetails',
      type: 'richText',
      label: 'More text',
      admin: { description: 'Shown under the pictures' },
    },
  ],
}
