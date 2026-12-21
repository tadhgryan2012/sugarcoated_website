import type { CollectionConfig } from 'payload'

export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: { useAsTitle: 'email' },
  fields: [
    { name: 'email', type: 'email' },
    { name: 'product', type: 'relationship', relationTo: 'products' },
    { name: 'total', type: 'number' },
    { name: 'stripeSessionId', type: 'text', unique: true, required: true },
  ],
}
