import type { CollectionConfig } from 'payload'

const nobody = () => false

/** What visitors have put in their baskets. Only the site itself uses these. */
export const BasketItems: CollectionConfig = {
  slug: 'basket-items',
  admin: { hidden: true },
  access: { create: nobody, read: nobody, update: nobody, delete: nobody },
  fields: [
    // Kept in a cookie by the visitor's browser. Nobody can guess it.
    { name: 'basket', type: 'text', required: true, index: true },
    { name: 'product', type: 'relationship', relationTo: 'products', index: true },
    // As they were filled in. Checked again, and priced, each time the basket is looked at.
    { name: 'answers', type: 'json', required: true },
    { name: 'pictures', type: 'relationship', relationTo: 'private-files', hasMany: true },
  ],
}
