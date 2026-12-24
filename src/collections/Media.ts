import type { CollectionConfig } from 'payload'

import { seedKey } from '../lib/seedKey'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Picture or file', plural: 'Pictures and files' },
  admin: {
    description:
      'Anyone can open what is here. Files you sell go under Products, Private files instead.',
  },
  access: {
    read: () => true,
  },
  fields: [
    seedKey,
    {
      name: 'alt',
      type: 'text',
      required: true,
      label: 'What it shows',
      admin: { description: 'Read out to people who cannot see it, and used by search engines' },
    },
  ],
  upload: true,
}
