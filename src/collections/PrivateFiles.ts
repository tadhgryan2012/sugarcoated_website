import path from 'path'
import type { CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'

export const privateFolder = path.resolve(process.cwd(), 'private-files')

/** Files that visitors cannot open: what is sold, and pictures that belong to an order. */
export const PrivateFiles: CollectionConfig = {
  slug: 'private-files',
  labels: { singular: 'Private file', plural: 'Private files' },
  admin: {
    group: 'Orders',
    description:
      'Recipes and other files you sell, and pictures from customers. Only you can open these. Someone who buys a download gets its files.',
  },
  access: staffOnlyAccess,
  upload: { staticDir: privateFolder },
  fields: [],
}
