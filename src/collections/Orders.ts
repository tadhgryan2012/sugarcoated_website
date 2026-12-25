import { APIError, type CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { sums } from '../lib/orders'
import { firstType, typeByKey, typeOf } from '../lib/productTypes'
import { closeOpen } from '../lib/payments'
import { idOf, tagForOrder } from '../lib/tags'
import { newToken, orderEndpoints } from './orderEndpoints'

// Set by the site alone: a form left open must not put an old value back.
const bySite = { access: { update: () => false }, admin: { hidden: true } }

const day = { date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' } } as const

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Order', plural: 'Orders' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'customer', 'dueDate', 'progress'],
    components: { views: { list: { Component: '/components/admin/orders/OrderList#OrderList' } } },
  },
  access: staffOnlyAccess,
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        // From before there were types, or from someone who was paying at that moment.
        if (data.kind) {
          const key = data.kind === 'product' ? 'shop' : data.kind
          data.type = (await typeByKey(req.payload, key, req))?.id ?? null
          data.kind = null
        }
        if (data.type === undefined || idOf(data.type) === idOf(originalDoc?.type)) return data
        // Copied, so that changing the type later changes nothing that was agreed.
        const type = await typeOf(req.payload, data.type, req)
        data.usualDeposit = type?.deposit ?? null
        data.balanceBefore = type?.balanceBefore ?? null
        return data
      },
      ({ data, operation }) => {
        if (operation === 'create') return { ...data, token: newToken(), openSession: null }
        return data
      },
    ],
    afterChange: [
      ({ doc, previousDoc, operation, req }) =>
        tagForOrder(req, doc, operation === 'create' ? undefined : previousDoc),
      async ({ doc, previousDoc, operation, req }) => {
        if (operation === 'create' || !previousDoc?.openSession) return
        // A payment page that is already open would still ask for the old amount.
        const asks = (order: typeof doc) => {
          const { total, deposit } = sums(order, [])
          return [total, deposit, order.progress === 'cancelled', order.settled, order.token].join()
        }
        if (asks(doc) !== asks(previousDoc)) await closeOpen(req.payload, doc, req)
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const where = { order: { equals: id } }
        if ((await req.payload.count({ collection: 'payments', where, req })).totalDocs) {
          throw new APIError(
            'This order has payments, so it cannot be deleted. Set it to Cancelled instead.',
            400,
            null,
            true,
          )
        }
        await req.payload.update({
          collection: 'form-entries',
          where,
          data: { order: null, status: 'new' },
          req,
        })
      },
    ],
  },
  endpoints: orderEndpoints,
  fields: [
    {
      name: 'money',
      type: 'ui',
      admin: { components: { Field: '/components/admin/orders/OrderMoney#OrderMoney' } },
    },
    {
      name: 'title',
      type: 'text',
      label: 'What it is',
      // Checked here rather than in the database, so that older orders do not stand in the way.
      validate: (value: unknown) => Boolean(String(value ?? '').trim()) || 'Give it a short name',
      admin: {
        placeholder: 'Unicorn cake, 8 inch',
        description: 'Customers see this on their payment page',
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'customer', type: 'relationship', relationTo: 'customers', label: 'Customer' },
        {
          name: 'type',
          type: 'relationship',
          relationTo: 'product-types',
          index: true,
          label: 'Type',
          defaultValue: async ({ req }) => (await firstType(req.payload, req))?.id,
          admin: {
            components: {
              Field: {
                path: '/components/admin/types/TypePicker#TypePicker',
                clientProps: { for: 'orders', none: 'Something else' },
              },
            },
          },
        },
        // The fixed kinds there were before. Kept so that older orders can be given a type.
        {
          name: 'kind',
          type: 'select',
          options: ['cake', 'wedding', 'party', 'class', 'product', 'other'],
          admin: { hidden: true },
        },
        { name: 'usualDeposit', type: 'number', ...bySite },
        { name: 'balanceBefore', type: 'number', ...bySite },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'dueDate', type: 'date', label: 'Day it is due', admin: day },
        { name: 'dueTime', type: 'text', label: 'Time', admin: { placeholder: '4pm' } },
        {
          name: 'handover',
          type: 'select',
          defaultValue: 'collect',
          label: 'How they get it',
          options: [
            { label: 'They collect it', value: 'collect' },
            { label: 'You deliver it', value: 'deliver' },
            { label: 'They come to you', value: 'attend' },
            { label: 'They choose: collect or delivery', value: 'choose' },
          ],
        },
        {
          name: 'deliveryPrice',
          type: 'number',
          min: 0,
          label: 'Delivery would cost',
          admin: {
            condition: (data) => data?.handover === 'choose',
            description: 'In euro. They choose on their payment page, before they pay.',
          },
          validate: (value: unknown, { data }: { data: unknown }) =>
            (data as { handover?: string })?.handover !== 'choose' ||
            (typeof value === 'number' && value >= 0) ||
            'Type what it costs, or 0',
        },
      ],
    },
    {
      type: 'row',
      admin: { condition: (data) => !data?.session },
      fields: [
        {
          name: 'hours',
          type: 'number',
          min: 0,
          max: 168,
          label: 'Hours of work',
          admin: { description: 'For all of it, such as 6 or 2.5. Customers never see this.' },
        },
        {
          name: 'week',
          type: 'ui',
          admin: { components: { Field: '/components/admin/orders/OrderWeek#OrderWeek' } },
        },
      ],
    },
    {
      name: 'wanted',
      type: 'text',
      label: 'The day they asked for, in their words',
      admin: { readOnly: true, condition: (data) => Boolean(data?.wanted) },
    },
    {
      name: 'address',
      type: 'textarea',
      label: 'Deliver to',
      admin: { condition: (data) => data?.handover === 'deliver' },
    },
    {
      name: 'chosen',
      type: 'textarea',
      label: 'What they chose. Customers see this on their payment page.',
      admin: { rows: 5, condition: (data) => Boolean(data?.product || data?.chosen) },
    },
    {
      name: 'quantity',
      type: 'number',
      min: 1,
      label: 'How many places',
      admin: { condition: (data) => Boolean(data?.session) },
    },
    {
      name: 'details',
      type: 'textarea',
      label: 'Details. Customers never see these.',
      admin: { rows: 6 },
    },
    {
      name: 'pictures',
      type: 'upload',
      relationTo: 'private-files',
      hasMany: true,
      label: 'Pictures. Only you see these.',
    },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          type: 'number',
          min: 0,
          label: 'Price in euro',
          admin: { description: 'Leave empty until it is agreed' },
        },
        {
          name: 'deposit',
          type: 'number',
          min: 0,
          label: 'Deposit in euro',
          admin: {
            description: 'Left empty, it is the usual one for its type. Type 0 for none.',
          },
        },
        {
          name: 'balanceDate',
          type: 'date',
          label: 'Rest to be paid by',
          admin: {
            ...day,
            description: 'Left empty, it is as usual for its type, or the day it is due',
          },
        },
      ],
    },
    {
      name: 'extras',
      type: 'array',
      label: 'Extras, and money off',
      labels: { singular: 'Extra', plural: 'Extras' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', label: 'Extra', admin: { placeholder: 'Cake topper' } },
            {
              name: 'price',
              type: 'number',
              label: 'Price in euro',
              admin: { description: 'With a minus in front, it is money off' },
            },
          ],
        },
      ],
    },
    {
      name: 'progress',
      type: 'select',
      defaultValue: 'agreed',
      label: 'Progress',
      options: [
        { label: 'Agreed', value: 'agreed' },
        { label: 'Making it', value: 'making' },
        { label: 'Ready', value: 'ready' },
        { label: 'Finished', value: 'finished' },
        { label: 'Cancelled', value: 'cancelled' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'settled',
      type: 'checkbox',
      label: 'Nothing more to pay',
      admin: {
        position: 'sidebar',
        description: 'Counts the order as fully paid, whatever has been recorded',
      },
    },
    {
      name: 'noReminders',
      type: 'checkbox',
      label: 'Send no reminders',
      admin: {
        position: 'sidebar',
        description: 'Leaves this order out of the reminders under Emails',
      },
    },
    { name: 'token', type: 'text', unique: true, ...bySite },
    { name: 'openSession', type: 'text', ...bySite },
    { name: 'product', type: 'relationship', relationTo: 'products', index: true, ...bySite },
    // The date of a class that it is a booking for.
    { name: 'session', type: 'text', index: true, ...bySite },
    // The same for everything that was paid for together.
    { name: 'basket', type: 'text', index: true, ...bySite },
    // From orders made before this one place for all of them.
    { name: 'email', type: 'email', ...bySite },
    { name: 'total', type: 'number', ...bySite },
    { name: 'stripeSessionId', type: 'text', unique: true, ...bySite },
  ],
}
