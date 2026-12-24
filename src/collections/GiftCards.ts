import { APIError, type CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { giftExpiry, keyOf, leftOnCard, newCode } from '../lib/codes'
import type { GiftCard } from '../payload-types'

export const codeField = {
  name: 'key',
  type: 'text',
  unique: true,
  admin: { hidden: true },
} as const

export const GiftCards: CollectionConfig = {
  slug: 'gift-cards',
  labels: { singular: 'Gift card', plural: 'Gift cards' },
  admin: {
    useAsTitle: 'code',
    defaultColumns: ['code', 'value', 'left', 'to', 'expires'],
    listSearchableFields: ['code', 'to', 'from', 'note'],
    description:
      'Those bought in the shop add themselves. Add one yourself if you sold it another way, or before this website.',
  },
  access: staffOnlyAccess,
  hooks: {
    beforeValidate: [
      ({ data, operation, originalDoc }) => {
        if (!data) return data
        const code = data.code?.trim() || originalDoc?.code || newCode()
        const expires = data.expires ?? (operation === 'create' ? giftExpiry() : undefined)
        return { ...data, code, key: keyOf(code), ...(expires && { expires }) }
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const where = { giftCard: { equals: id } }
        if ((await req.payload.count({ collection: 'payments', where, req })).totalDocs) {
          throw new APIError(
            'This gift card has been used, so it cannot be deleted. Tick "Stop this card" instead.',
            400,
            null,
            true,
          )
        }
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'value',
          type: 'number',
          min: 1,
          required: true,
          label: 'Worth, in euro',
          admin: { components: { Cell: '/components/admin/menu/Cells#PriceCell' } },
        },
        {
          name: 'left',
          type: 'number',
          virtual: true,
          label: 'Left on it',
          hooks: {
            afterRead: [
              async ({ data, req }) =>
                data?.id
                  ? Math.max(0, await leftOnCard(req.payload, data as GiftCard, req)) / 100
                  : undefined,
            ],
          },
          admin: {
            readOnly: true,
            components: { Cell: '/components/admin/menu/Cells#PriceCell' },
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'code',
          type: 'text',
          label: 'Code',
          validate: (value: unknown) =>
            !value || keyOf(value).length >= 6 || 'Use at least 6 letters or numbers',
          admin: { description: 'Left empty, one is made that nobody can guess' },
        },
        {
          name: 'expires',
          type: 'date',
          label: 'Last day',
          admin: {
            date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' },
            description: 'Left empty, five years from now, which the law asks for',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'to', type: 'text', label: 'For' },
        { name: 'from', type: 'text', label: 'From' },
      ],
    },
    { name: 'message', type: 'textarea', label: 'Message on it' },
    { name: 'note', type: 'text', label: 'Note. Only you see this.' },
    {
      name: 'stopped',
      type: 'checkbox',
      label: 'Stop this card',
      admin: { position: 'sidebar', description: 'Nobody can pay with it any more' },
    },
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      index: true,
      label: 'Bought with',
      admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.order) },
    },
    codeField,
  ],
}
