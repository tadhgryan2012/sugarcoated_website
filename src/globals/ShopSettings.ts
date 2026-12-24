import type { GlobalConfig } from 'payload'

import { signedIn } from '../access'

const dayOnly = { date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' } } as const

export const ShopSettings: GlobalConfig = {
  slug: 'shop-settings',
  label: 'Shop settings',
  admin: { group: 'Settings' },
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
    {
      name: 'closed',
      type: 'array',
      label: 'Days off',
      labels: { singular: 'Time off', plural: 'Time off' },
      admin: { description: 'Nobody can choose these days for collection or delivery' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'from', type: 'date', required: true, label: 'From', admin: dayOnly },
            {
              name: 'until',
              type: 'date',
              label: 'Until',
              admin: { ...dayOnly, description: 'Leave empty for one day' },
            },
          ],
        },
      ],
    },
  ],
}
