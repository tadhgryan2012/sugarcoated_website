import type { CollectionConfig } from 'payload'

const nobody = () => false

/**
 * What someone is about to pay for in the shop. It becomes an order once it is paid, and is
 * removed if it is not. Only the site itself uses these.
 */
export const Checkouts: CollectionConfig = {
  slug: 'checkouts',
  admin: { hidden: true },
  access: { create: nobody, read: nobody, update: nobody, delete: nobody },
  fields: [
    { name: 'token', type: 'text', unique: true, required: true },
    { name: 'product', type: 'relationship', relationTo: 'products', index: true },
    { name: 'session', type: 'text', index: true },
    { name: 'quantity', type: 'number', required: true },
    // The order as it will be made.
    { name: 'order', type: 'json', required: true },
    { name: 'person', type: 'json', required: true },
    { name: 'pictures', type: 'relationship', relationTo: 'private-files', hasMany: true },
    { name: 'stripeSession', type: 'text', index: true },
    { name: 'made', type: 'relationship', relationTo: 'orders' },
  ],
}
