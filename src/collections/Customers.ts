import type { CollectionConfig } from 'payload'

import { staffOnlyAccess } from '../access'
import { typeOf } from '../lib/productTypes'

export const Customers: CollectionConfig = {
  slug: 'customers',
  labels: { singular: 'Customer', plural: 'Customers' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'phone', 'tags', 'newsletter'],
    listSearchableFields: ['name', 'email', 'phone'],
    description:
      'Deleting a customer removes their details and enquiries for good. Their orders keep only the amounts and dates.',
  },
  access: staffOnlyAccess,
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        // Kept to be able to show that, and when, someone asked for it.
        if (data.newsletter && !originalDoc?.newsletter) {
          data.newsletterSince = new Date().toISOString()
        }
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const where = { customer: { equals: id } }
        await req.payload.delete({ collection: 'form-entries', where, req })
        const { docs } = await req.payload.find({
          collection: 'orders',
          where,
          depth: 0,
          pagination: false,
          req,
        })
        for (const order of docs) {
          await req.payload.update({
            collection: 'gift-cards',
            where: { order: { equals: order.id } },
            data: { to: null, from: null, message: null },
            req,
          })
          await req.payload.delete({
            collection: 'sent-emails',
            where: { order: { equals: order.id } },
            req,
          })
          if (order.pictures?.length) {
            await req.payload.delete({
              collection: 'private-files',
              where: { id: { in: order.pictures as number[] } },
              req,
            })
          }
          await req.payload.update({
            collection: 'orders',
            id: order.id,
            data: {
              customer: null,
              // The title may have a name in it.
              title: (await typeOf(req.payload, order.type, req))?.name ?? 'Order',
              details: null,
              chosen: null,
              pictures: [],
              address: null,
              wanted: null,
              email: null,
            },
            req,
          })
          await req.payload.update({
            collection: 'payments',
            where: { order: { equals: order.id } },
            data: { note: null },
            req,
          })
        }
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true, label: 'Name' },
    {
      name: 'email',
      type: 'email',
      unique: true,
      label: 'Email',
      admin: { description: 'If you leave it empty, it is filled in when they pay by card' },
      hooks: {
        // Nothing, not an empty text, so that two customers can be without one.
        beforeValidate: [({ value }) => value?.trim().toLowerCase() || null],
      },
    },
    { name: 'phone', type: 'text', label: 'Phone' },
    {
      name: 'reachedBy',
      type: 'select',
      label: 'Where you usually message',
      options: ['WhatsApp', 'Instagram', 'Facebook', 'Email', 'Phone'].map((label) => ({
        label,
        value: label.toLowerCase(),
      })),
    },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
      label: 'Tags',
      admin: {
        description: 'Groups they belong to. To tag many people at once, open the tag itself.',
        // It would replace the tags of all of them, instead of adding one.
        disableBulkEdit: true,
      },
    },
    {
      name: 'newsletter',
      type: 'checkbox',
      label: 'Gets the newsletter',
      admin: {
        description:
          'Ticked when they sign up on the website. Only tick it yourself if they asked for it.',
      },
    },
    {
      name: 'newsletterSince',
      type: 'date',
      label: 'Signed up on',
      access: { create: () => false, update: () => false },
      admin: { readOnly: true, condition: (data) => Boolean(data?.newsletter) },
    },
    { name: 'notes', type: 'textarea', label: 'Your notes. Customers never see these.' },
    {
      name: 'orders',
      type: 'join',
      collection: 'orders',
      on: 'customer',
      label: 'Orders',
      admin: { defaultColumns: ['title', 'dueDate', 'progress'], allowCreate: false },
    },
    {
      name: 'enquiries',
      type: 'join',
      collection: 'form-entries',
      on: 'customer',
      label: 'Enquiries',
      admin: { defaultColumns: ['summary', 'form', 'createdAt'], allowCreate: false },
    },
  ],
}
