import type { CollectionConfig } from 'payload'

import { signedIn } from '../access'
import { orderFromEnquiry } from '../lib/makeOrder'

const fixed = { readOnly: true }

/** What visitors have sent through the forms. Kept here whether or not the email gets through. */
export const FormEntries: CollectionConfig = {
  slug: 'form-entries',
  labels: { singular: 'Enquiry', plural: 'Enquiries' },
  admin: {
    group: 'Orders',
    useAsTitle: 'summary',
    defaultColumns: ['summary', 'form', 'createdAt', 'status'],
    description: 'What people have sent through your forms, newest first.',
  },
  // Only the site itself adds one, after checking it. Only someone signed in sees or removes one.
  access: { create: () => false, read: signedIn, update: signedIn, delete: signedIn },
  endpoints: [
    {
      path: '/:id/order',
      method: 'post',
      handler: async (req) => {
        if (!req.user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
        const id = await orderFromEnquiry(req.payload, Number(req.routeParams!.id))
        return Response.json({ id })
      },
    },
  ],
  defaultSort: '-createdAt',
  fields: [
    {
      name: 'enquiry',
      type: 'ui',
      admin: { components: { Field: '/components/admin/orders/Enquiry#Enquiry' } },
    },
    {
      name: 'status',
      type: 'select',
      label: 'Status',
      defaultValue: 'new',
      options: [
        { label: 'New', value: 'new' },
        { label: 'Order made', value: 'ordered' },
        { label: 'Closed', value: 'closed' },
      ],
      admin: { position: 'sidebar', description: 'Close it if no order will come of it' },
    },
    { name: 'summary', type: 'text', label: 'From', admin: fixed },
    { name: 'form', type: 'text', label: 'Which form', admin: fixed },
    {
      name: 'answers',
      type: 'array',
      labels: { singular: 'Answer', plural: 'Answers' },
      admin: { ...fixed, hidden: true },
      fields: [
        { name: 'question', type: 'text' },
        { name: 'answer', type: 'textarea' },
      ],
    },
    { name: 'customer', type: 'relationship', relationTo: 'customers', admin: { hidden: true } },
    { name: 'order', type: 'relationship', relationTo: 'orders', admin: { hidden: true } },
    {
      name: 'emailed',
      type: 'checkbox',
      label: 'Sent by email',
      admin: { ...fixed, position: 'sidebar' },
    },
  ],
}
