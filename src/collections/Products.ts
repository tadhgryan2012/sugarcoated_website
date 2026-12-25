import type { CollectionConfig, Condition, Field } from 'payload'

import { hideFromSearch } from '../fields/hideFromSearch'
import { copySlug, validateProductSlug } from '../lib/content'
import { seedKey } from '../lib/seedKey'
import { orderings, type Rules, type Use, ways, withType } from '../lib/productTypes'
import { bookings, type Sells, sells, takings, weekdays } from '../lib/shop'
import { productEndpoints } from './productEndpoints'

/** How it is sold, as the form is filled in now. */
const soldAs = (data: any): Sells =>
  data?.ordering === 'ask' ? 'ask' : ((data?.rules as Rules)?.gets ?? data?.sells ?? 'item')
const only =
  (...kinds: Sells[]): Condition =>
  (data) =>
    kinds.includes(soldAs(data))
/** What its type leaves out is only shown if something was filled in before. */
const using =
  (use: Use, name: string, ...kinds: Sells[]): Condition =>
  (data) => {
    const value = data?.[name]
    const filled = Array.isArray(value) ? value.length > 0 : typeof value === 'number'
    const has = (data?.rules as Rules)?.uses?.includes(use) ?? true
    return kinds.includes(soldAs(data)) && (has || filled)
  }

const dayOnly = { date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' } } as const

const choices: Field = {
  name: 'choices',
  type: 'array',
  label: 'What people choose or tell you',
  labels: { singular: 'Question', plural: 'Questions' },
  admin: {
    condition: using('choices', 'choices', 'item', 'class', 'download'),
    description:
      'Such as a flavour, the words on a topper, or an extra that costs more. Asked when they order.',
    components: { RowLabel: '/components/admin/orders/RowLabel#RowLabel' },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'label',
          type: 'text',
          required: true,
          label: 'Question',
          admin: { placeholder: 'Flavour' },
        },
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'pick',
          label: 'How they answer',
          options: [
            { label: 'Pick one from a list', value: 'pick' },
            { label: 'Tick it to add it', value: 'tick' },
            { label: 'Type a few words', value: 'words' },
            { label: 'Type a longer answer', value: 'text' },
            { label: 'Add a picture', value: 'picture' },
          ],
        },
      ],
    },
    {
      name: 'options',
      type: 'array',
      label: 'The list',
      labels: { singular: 'Option', plural: 'Options' },
      admin: {
        condition: (_, row) => row?.type === 'pick',
        components: { RowLabel: '/components/admin/orders/RowLabel#RowLabel' },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'label',
              type: 'text',
              required: true,
              label: 'Option',
              admin: { placeholder: 'Chocolate biscuit' },
            },
            {
              name: 'price',
              type: 'number',
              min: 0,
              label: 'Costs this much more',
              admin: { description: 'In euro. Leave empty for nothing.' },
            },
          ],
        },
      ],
    },
    {
      name: 'price',
      type: 'number',
      min: 0,
      label: 'Costs this much more',
      admin: {
        description: 'In euro. Leave empty for nothing.',
        condition: (_, row) => row?.type === 'tick',
      },
    },
    {
      name: 'required',
      type: 'checkbox',
      label: 'They have to answer',
      admin: { condition: (_, row) => row?.type !== 'tick' },
    },
    {
      name: 'help',
      type: 'text',
      label: 'Small print under it',
      admin: { description: 'Optional' },
    },
  ],
}

export const Products: CollectionConfig = {
  slug: 'products',
  admin: {
    components: {
      edit: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'sections', 'price', 'hidden'],
  },
  access: { read: ({ req }) => (req.user ? true : { hidden: { not_equals: true } }) },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc, req }) => withType(req.payload, data ?? {}, originalDoc, req),
    ],
  },
  endpoints: productEndpoints,
  fields: [
    {
      name: 'state',
      type: 'ui',
      admin: { components: { Field: '/components/admin/orders/ProductState#ProductState' } },
    },
    seedKey,
    hideFromSearch,
    { name: 'name', type: 'text', required: true, label: 'Product name' },
    {
      name: 'sells',
      type: 'select',
      // Worked out from the type and from how it is ordered.
      options: Object.entries(sells).map(([value, label]) => ({ label, value })),
      admin: { hidden: true },
    },
    { name: 'rules', type: 'json', admin: { hidden: true, disableListColumn: true } },
    {
      name: 'type',
      type: 'relationship',
      relationTo: 'product-types',
      index: true,
      label: 'Type',
      validate: (value: unknown, { req }: any) =>
        Boolean(value || !req?.user) || 'Choose what type it is',
      admin: {
        components: {
          Field: {
            path: '/components/admin/types/TypePicker#TypePicker',
            clientProps: {
              for: 'products',
              description:
                'It fills in what is usual for a new product. Add your own under Types of product.',
            },
          },
        },
      },
    },
    {
      name: 'ordering',
      type: 'select',
      label: 'How do people order it?',
      options: Object.entries(orderings).map(([value, label]) => ({ label, value })),
    },
    {
      name: 'booking',
      type: 'select',
      label: 'How do people come?',
      defaultValue: () => 'website',
      options: Object.entries(bookings).map(([value, label]) => ({ label, value })),
      admin: { condition: only('class') },
    },
    {
      name: 'place',
      type: 'text',
      label: 'Where is it?',
      admin: {
        condition: only('class'),
        placeholder: 'The Main Guard, Clonmel',
        description: 'Left empty, at your studio',
      },
    },
    {
      name: 'bookings',
      type: 'ui',
      admin: {
        condition: only('class'),
        components: { Field: '/components/admin/orders/Bookings#Bookings' },
      },
    },
    {
      name: 'sections',
      type: 'relationship',
      relationTo: 'shop-sections',
      hasMany: true,
      label: 'Shop sections',
    },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          type: 'number',
          min: 0,
          label: 'Price',
          validate: (value: unknown, { data }: { data: unknown }) => {
            if (value === null || value === undefined) return true
            if (typeof value !== 'number' || value < 0) return 'Type a price, for example 8.50'
            // Only coming to something can be free.
            const free = soldAs(data) === 'class' && value === 0
            return free || value >= 0.5 || 'A card payment is at least €0.50'
          },
          admin: {
            condition: only('item', 'class', 'download'),
            components: { Cell: '/components/admin/menu/Cells#PriceCell' },
            description:
              'In euro, e.g. 8.50. For one, or for one person at a class or event. Type 0 for a free event.',
          },
        },
        {
          name: 'deposit',
          type: 'number',
          min: 0,
          label: 'Deposit',
          admin: {
            condition: (data) =>
              only('item', 'class')(data, {}, {} as never) &&
              (soldAs(data) !== 'class' || (data.booking ?? 'website') === 'website'),
            description: 'Left empty, the full price is paid when ordering',
          },
          validate: (value: unknown, { data }: { data: unknown }) => {
            const price = (data as { price?: number })?.price
            if (typeof value !== 'number' || !value) return true
            if (value < 0.5) return 'A card payment is at least €0.50'
            return !price || value <= price || 'The deposit is more than the price'
          },
        },
      ],
    },
    {
      name: 'amounts',
      type: 'number',
      hasMany: true,
      min: 1,
      label: 'Amounts to choose from',
      admin: {
        condition: only('gift'),
        description: 'In euro. Type one and press Enter, then the next.',
      },
    },
    {
      name: 'priceWords',
      type: 'text',
      label: 'Price in words',
      admin: { condition: only('ask'), placeholder: 'From €125' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'askLink',
          type: 'text',
          label: 'Page its button opens',
          admin: {
            condition: only('ask'),
            placeholder: '/celebration-cakes',
            description: 'One of your pages, usually with a form on it',
          },
        },
        {
          name: 'askLabel',
          type: 'text',
          label: 'Words on the button',
          admin: { condition: only('ask'), placeholder: 'Ask about this' },
        },
      ],
    },
    {
      name: 'files',
      type: 'relationship',
      relationTo: 'private-files',
      hasMany: true,
      label: 'Files people get',
      admin: {
        condition: only('download'),
        description:
          'Use the + to upload one. Only people who paid can open them, on the page they get after paying.',
      },
    },
    {
      name: 'sessions',
      type: 'array',
      label: 'Dates',
      labels: { singular: 'Date', plural: 'Dates' },
      admin: {
        condition: only('class'),
        components: { RowLabel: '/components/admin/orders/RowLabel#RowLabel' },
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'date', type: 'date', required: true, label: 'Day', admin: dayOnly },
            { name: 'time', type: 'text', label: 'Time', admin: { placeholder: '10am to 1pm' } },
            {
              name: 'places',
              type: 'number',
              min: 0,
              label: 'Places',
              admin: {
                description:
                  'How many people can come, with those already booked. Left empty, there is no limit.',
              },
            },
          ],
        },
      ],
    },
    {
      name: 'taking',
      type: 'select',
      label: 'Can people order it?',
      defaultValue: () => 'auto',
      options: Object.entries(takings).map(([value, label]) => ({ label, value })),
      admin: {
        condition: (data) =>
          soldAs(data) !== 'ask' && !(soldAs(data) === 'class' && data.booking === 'none'),
        description:
          'Your own say, for this product only. Days off, and the places at a class, count either way.',
      },
    },
    {
      name: 'hours',
      type: 'number',
      min: 0,
      max: 168,
      label: 'Hours of work',
      admin: {
        condition: (data) =>
          soldAs(data) === 'class' || (soldAs(data) === 'item' && data.when !== 'none'),
        description:
          'To make one, such as 2 or 0.5. For a class: for each date, however many come. It is taken from the hours of the week it is due. Left empty, it takes none and there is no limit.',
      },
    },
    {
      name: 'when',
      type: 'select',
      label: 'When can it be ready?',
      defaultValue: 'notice',
      options: [
        { label: 'After some days’ notice', value: 'notice' },
        { label: 'Only on days I list', value: 'days' },
        { label: 'Do not ask for a day', value: 'none' },
      ],
      admin: { condition: only('item') },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'notice',
          type: 'number',
          min: 0,
          label: 'Days’ notice you need',
          admin: {
            condition: (data) => only('item')(data, {}, {} as never) && data.when !== 'none',
          },
        },
        {
          name: 'weekdays',
          type: 'select',
          hasMany: true,
          label: 'Days it can be collected',
          options: weekdays.map((label, i) => ({ label, value: String(i) })),
          admin: {
            condition: (data) => only('item')(data, {}, {} as never) && data.when === 'notice',
            description:
              'Such as Thursday, Friday and Saturday. Left empty, any day but your days off. Delivery can be on any day.',
          },
        },
      ],
    },
    {
      name: 'days',
      type: 'array',
      label: 'The days',
      labels: { singular: 'Day', plural: 'Days' },
      admin: {
        condition: (data) => only('item')(data, {}, {} as never) && data.when === 'days',
        components: { RowLabel: '/components/admin/orders/RowLabel#RowLabel' },
      },
      fields: [{ name: 'date', type: 'date', required: true, label: 'Day', admin: dayOnly }],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'ways',
          type: 'select',
          hasMany: true,
          label: 'Collection or delivery?',
          options: Object.entries(ways).map(([value, label]) => ({ label, value })),
          admin: {
            condition: only('item'),
            description: 'Choose both to let the customer pick. Left empty, they collect it.',
          },
        },
        {
          name: 'delivery',
          type: 'number',
          min: 0,
          label: 'Delivery costs',
          admin: {
            condition: (data) => soldAs(data) === 'item' && data?.ways?.includes('deliver'),
            description: 'In euro. Type 0 if it is free.',
          },
        },
      ],
    },
    choices,
    // The hours that things take came instead. Kept so that the upgrade can read it.
    { name: 'stock', type: 'number', admin: { hidden: true, disableListColumn: true } },
    { name: 'image', type: 'upload', relationTo: 'media', label: 'Main picture' },
    {
      name: 'gallery',
      type: 'array',
      label: 'More pictures',
      labels: { singular: 'Picture', plural: 'Pictures' },
      fields: [{ name: 'image', type: 'upload', relationTo: 'media', label: 'Picture' }],
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Short description',
      admin: { description: 'Shown in the shop' },
    },
    {
      name: 'details',
      type: 'richText',
      label: 'Full description',
      admin: { description: 'Shown on its own page, beside the pictures' },
    },
    {
      name: 'moreDetails',
      type: 'richText',
      label: 'More text',
      admin: { description: 'Shown under the pictures' },
    },
    {
      name: 'hidden',
      type: 'checkbox',
      label: 'Hide from the shop',
      admin: {
        position: 'sidebar',
        components: { Cell: '/components/admin/menu/Cells#YesCell' },
        description: 'Nobody can see or order it until you untick this',
      },
    },
    {
      name: 'showFrom',
      type: 'date',
      label: 'In the shop from',
      admin: { position: 'sidebar', ...dayOnly, description: 'For something seasonal' },
    },
    {
      name: 'showUntil',
      type: 'date',
      label: 'In the shop until',
      admin: { position: 'sidebar', ...dayOnly, description: 'The last day it shows' },
    },
    {
      name: 'position',
      type: 'number',
      label: 'Place in its section',
      admin: {
        position: 'sidebar',
        description: '1 comes first. Products without a number come last, newest first.',
      },
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      label: 'Web address',
      admin: { position: 'sidebar', description: 'What comes after /product/, e.g. gift-card' },
      // Stored as nothing when left empty, so two empty addresses do not count as the same one.
      hooks: {
        beforeValidate: [({ value }) => (value === '' ? null : value)],
        beforeDuplicate: [copySlug],
      },
      validate: validateProductSlug,
    },
    // The fixed sections there were before. Kept so that the upgrade can read them.
    {
      name: 'categories',
      type: 'select',
      hasMany: true,
      options: ['booking-links', 'workshops', 'products', 'downloads', 'gift-card'],
      admin: { hidden: true },
    },
  ],
}
