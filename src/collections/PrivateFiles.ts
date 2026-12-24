import type { CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { folders } from '../lib/storage'

/** Files that visitors cannot open: what is sold, and pictures that belong to an order. */
export const PrivateFiles: CollectionConfig = {
  slug: 'private-files',
  labels: { singular: 'Private file', plural: 'Private files' },
  admin: {
    description:
      'Recipes and other files you sell, and pictures from customers. Only you can open these. Someone who buys a download gets its files.',
  },
  access: staffOnlyAccess,
  upload: { staticDir: folders['private-files'] },
  fields: [],
}
