import { APIError, type CollectionConfig } from 'payload'

import { signedIn } from '../access'
import { closeOpen } from '../lib/payments'

export const paidHow = {
  cash: 'Cash',
  bank: 'Bank transfer',
  card: 'Card machine',
  other: 'Another way',
  website: 'Card, on the website',
  giftcard: 'Gift card',
}

/**
 * Money received for an order, or given back. Kept apart from the order, so that saving an order
 * cannot undo a payment that has just arrived. Shown and added on the order itself.
 */
export const Payments: CollectionConfig = {
  slug: 'payments',
  admin: { hidden: true },
  access: { create: signedIn, read: signedIn, update: () => false, delete: signedIn },
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        // Cash was taken: a payment page left open would still ask for it.
        if (doc.how === 'website' || doc.how === 'giftcard') return
        const id = typeof doc.order === 'object' ? doc.order.id : doc.order
        const order = await req.payload.findByID({ collection: 'orders', id, depth: 0, req })
        await closeOpen(req.payload, order, req)
      },
    ],
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && req.user && ['website', 'giftcard'].includes(data.how)) {
          throw new APIError('Payments on the website add themselves.', 400, null, true)
        }
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        if (!req.user) return
        const payment = await req.payload.findByID({ collection: 'payments', id, depth: 0, req })
        if (payment.stripeSession) {
          throw new APIError(
            'A payment on the website cannot be removed. If you gave it back, record that as money returned.',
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
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      required: true,
      index: true,
    },
    {
      name: 'amount',
      type: 'number',
      required: true,
      validate: (value: unknown) =>
        (typeof value === 'number' && Number.isFinite(value) && Math.round(value * 100) !== 0) ||
        'Type an amount',
    },
    {
      name: 'how',
      type: 'select',
      required: true,
      options: Object.entries(paidHow).map(([value, label]) => ({ label, value })),
    },
    { name: 'date', type: 'date', required: true, defaultValue: () => new Date().toISOString() },
    { name: 'note', type: 'text' },
    { name: 'giftCard', type: 'relationship', relationTo: 'gift-cards', index: true },
    // Makes sure that one payment is never counted twice.
    { name: 'stripeSession', type: 'text', unique: true },
  ],
}
