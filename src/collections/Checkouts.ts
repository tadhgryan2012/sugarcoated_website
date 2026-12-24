import type { CollectionConfig } from 'payload'

const nobody = () => false

/**
 * What someone is about to pay for in the shop, one for each thing in their basket. They become
 * orders once they are paid, and are removed if they are not. Only the site itself uses these.
 */
export const Checkouts: CollectionConfig = {
  slug: 'checkouts',
  admin: { hidden: true },
  access: { create: nobody, read: nobody, update: nobody, delete: nobody },
  fields: [
    // The same for everything that is paid for together.
    { name: 'token', type: 'text', index: true, required: true },
    { name: 'basket', type: 'text', index: true },
    { name: 'item', type: 'number' },
    { name: 'product', type: 'relationship', relationTo: 'products', index: true },
    { name: 'session', type: 'text', index: true },
    { name: 'quantity', type: 'number', required: true },
    // The order as it will be made.
    { name: 'order', type: 'json', required: true },
    { name: 'person', type: 'json', required: true },
    { name: 'pictures', type: 'relationship', relationTo: 'private-files', hasMany: true },
    // In cents: what is paid by card for it now, and what comes from gift cards.
    { name: 'card', type: 'number' },
    { name: 'gifts', type: 'json' },
    // For a gift card: what is on it.
    { name: 'gift', type: 'json' },
    { name: 'stripeSession', type: 'text', index: true },
    { name: 'made', type: 'relationship', relationTo: 'orders' },
  ],
}
