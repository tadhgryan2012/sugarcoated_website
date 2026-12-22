import type { CollectionConfig } from 'payload'

import { seedKey } from '../lib/seedKey'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
  },
  fields: [
    seedKey,
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
  upload: true,
}
