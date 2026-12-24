import type { CollectionConfig } from 'payload'

import { validateProductSlug } from '../lib/content'
import { seedKey } from '../lib/seedKey'

export const slugOf = (words: string) =>
  words
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const ShopSections: CollectionConfig = {
  slug: 'shop-sections',
  labels: { singular: 'Shop section', plural: 'Shop sections' },
  admin: {
    group: 'Orders',
    useAsTitle: 'title',
    defaultColumns: ['title', 'position'],
    description:
      'The parts of the shop, such as "Cakes" or "Christmas". One with nothing in it is not shown. Put products in a section on the product.',
  },
  defaultSort: 'position',
  access: { read: () => true },
  fields: [
    seedKey,
    { name: 'title', type: 'text', required: true, label: 'Name' },
    {
      name: 'text',
      type: 'textarea',
      label: 'Words under the name',
      admin: { description: 'Optional' },
    },
    {
      name: 'position',
      type: 'number',
      label: 'Place in the shop',
      admin: { description: '1 comes first' },
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      label: 'Web address',
      admin: { description: 'Left empty, it is made from the name' },
      hooks: {
        beforeValidate: [
          ({ value, data }) => value || slugOf(String(data?.title ?? '')) || undefined,
        ],
      },
      validate: validateProductSlug,
    },
  ],
}
