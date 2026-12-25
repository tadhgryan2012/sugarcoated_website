import type { GlobalConfig } from 'payload'

import { signedIn } from '../access'

export const ShopSettings: GlobalConfig = {
  slug: 'shop-settings',
  label: 'Wording of the shop',
  access: { read: () => true, update: signedIn },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Title of the shop',
      defaultValue: 'Sugarcoated By Lisa Delicious Items',
    },
    { name: 'text', type: 'textarea', label: 'Words under the title' },
    {
      name: 'collection',
      type: 'textarea',
      label: 'About collecting',
      defaultValue: 'Collection is from my studio in Ardfinnan. I will confirm the time with you.',
      admin: { description: 'Shown when someone orders, and on their order' },
    },
    // Now in the working hours. Kept so that the upgrade can read it.
    {
      name: 'closed',
      type: 'array',
      admin: { hidden: true },
      fields: [
        { name: 'from', type: 'date', required: true },
        { name: 'until', type: 'date' },
      ],
    },
  ],
}
