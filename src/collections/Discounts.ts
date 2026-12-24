import type { CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { keyOf } from '../lib/codes'
import { codeField } from './GiftCards'

const dayOnly = { date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' } } as const

export const Discounts: CollectionConfig = {
  slug: 'discounts',
  labels: { singular: 'Discount code', plural: 'Discount codes' },
  admin: {
    useAsTitle: 'code',
    defaultColumns: ['code', 'kind', 'off', 'until'],
    description:
      'Codes people type in their basket for money off. Not off delivery or gift cards. To end one, delete it or set its last day.',
  },
  access: staffOnlyAccess,
  hooks: {
    beforeValidate: [
      ({ data }) =>
        data?.code ? { ...data, code: data.code.trim(), key: keyOf(data.code) } : data,
    ],
  },
  fields: [
    {
      name: 'code',
      type: 'text',
      required: true,
      label: 'Code',
      validate: (value: unknown) => keyOf(value).length >= 3 || 'Use at least 3 letters or numbers',
      admin: { placeholder: 'EASTER10' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'off',
          type: 'number',
          required: true,
          label: 'How much off',
          min: 0.01,
          validate: (value: unknown, { siblingData }: { siblingData: unknown }) => {
            if (typeof value !== 'number' || value <= 0) return 'Type how much, for example 10'
            const { kind } = siblingData as { kind?: string }
            return kind === 'euro' || value <= 100 || 'That is more than everything'
          },
        },
        {
          name: 'kind',
          type: 'select',
          required: true,
          defaultValue: 'percent',
          label: 'Of what',
          options: [
            { label: 'Percent', value: 'percent' },
            { label: 'Euro, off the whole basket', value: 'euro' },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'from', type: 'date', label: 'First day', admin: dayOnly },
        {
          name: 'until',
          type: 'date',
          label: 'Last day',
          admin: { ...dayOnly, description: 'Left empty, until you delete it' },
        },
      ],
    },
    codeField,
  ],
}
