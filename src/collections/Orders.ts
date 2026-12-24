import { APIError, type CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { orderKinds, sums } from '../lib/orders'
import { closeOpen } from '../lib/payments'
import { newToken, orderEndpoints } from './orderEndpoints'

// Set by the site alone: a form left open must not put an old value back.
const bySite = { access: { update: () => false }, admin: { hidden: true } }

const day = { date: { pickerAppearance: 'dayOnly', displayFormat: 'EEE d MMM yyyy' } } as const

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Order', plural: 'Orders' },
  admin: {
    group: 'Orders',
    useAsTitle: 'title',
    defaultColumns: ['title', 'customer', 'dueDate', 'progress'],
    components: { views: { list: { Component: '/components/admin/orders/OrderList#OrderList' } } },
  },
  access: staffOnlyAccess,
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        if (operation === 'create') return { ...data, token: newToken(), openSession: null }
        return data
      },
    ],
    afterChange: [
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
          name: 'kind',
          type: 'select',
          defaultValue: 'cake',
          label: 'Kind',
          options: Object.entries(orderKinds).map(([value, { label }]) => ({ label, value })),
        },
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
          ],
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
      name: 'details',
      type: 'textarea',
      label: 'Details. Customers never see these.',
      admin: { rows: 6 },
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
            description:
              'Left empty: €25 for a celebration cake, €50 for a party, €100 for a wedding cake or class. Type 0 for none.',
          },
        },
        {
          name: 'balanceDate',
          type: 'date',
          label: 'Rest to be paid by',
          admin: {
            ...day,
            description: 'Left empty: two weeks before a wedding, otherwise the day it is due',
          },
        },
      ],
    },
    {
      name: 'extras',
      type: 'array',
      label: 'Extras that cost more',
      labels: { singular: 'Extra', plural: 'Extras' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', label: 'Extra', admin: { placeholder: 'Cake topper' } },
            { name: 'price', type: 'number', min: 0, label: 'Price in euro' },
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
    { name: 'token', type: 'text', unique: true, ...bySite },
    { name: 'openSession', type: 'text', ...bySite },
    { name: 'product', type: 'relationship', relationTo: 'products', ...bySite },
    // From orders made before this one place for all of them.
    { name: 'email', type: 'email', ...bySite },
    { name: 'total', type: 'number', ...bySite },
    { name: 'stripeSessionId', type: 'text', unique: true, ...bySite },
  ],
}
