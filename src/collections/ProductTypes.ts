import { APIError, type CollectionConfig, type Condition, type Field } from 'payload'

import { staffOnlyAccess } from '../access'
import { exampleEmail } from '../lib/customerEmails'
import { customerEmails, type EmailKind } from '../lib/emailWords'
import { type Gets, gets, orderings, uses, ways } from '../lib/productTypes'
import { seedKey } from '../lib/seedKey'
import { bookings } from '../lib/shop'

const only =
  (...kinds: Gets[]): Condition =>
  (data) =>
    kinds.includes(data?.gets)

const options = (from: Record<string, string>) =>
  Object.entries(from).map(([value, label]) => ({ label, value }))

/** One email, which is as it is for everything until something is filled in here. */
const email = (kind: EmailKind): Field => {
  const usual = customerEmails[kind]
  return {
    name: kind,
    type: 'group',
    label: usual.name,
    admin: {
      description: usual.about,
      // Nothing is made or collected for these, and they are always paid at once.
      ...(['balance', 'soon'].includes(kind) && { condition: only('item', 'class') }),
    },
    fields: [
      {
        type: 'row',
        fields: [
          ...(kind === 'link'
            ? []
            : [
                {
                  name: 'send',
                  type: 'select',
                  label: 'Send it',
                  options: [
                    { label: 'As under Emails', value: 'general' },
                    { label: 'Yes', value: 'yes' },
                    { label: 'No', value: 'no' },
                  ],
                  admin: { placeholder: 'As under Emails' },
                } as Field,
              ]),
          ...('days' in usual
            ? [
                {
                  name: 'days',
                  type: 'number',
                  min: 0,
                  max: 60,
                  label: 'How many days before',
                  admin: { placeholder: 'As under Emails' },
                } as Field,
              ]
            : []),
        ],
      },
      {
        name: 'subject',
        type: 'text',
        label: 'Subject',
        admin: { placeholder: 'As under Emails' },
      },
      {
        name: 'message',
        type: 'textarea',
        label: 'Message',
        admin: { rows: 6, placeholder: 'As under Emails' },
      },
      {
        name: 'example',
        type: 'ui',
        admin: {
          components: {
            Field: {
              path: '/components/admin/orders/ExampleEmail#ExampleEmail',
              clientProps: { kind },
            },
          },
        },
      },
    ],
  }
}

/** What products and orders are, such as wedding cakes. The owner can add their own. */
export const ProductTypes: CollectionConfig = {
  slug: 'product-types',
  labels: { singular: 'Type of product', plural: 'Types of product' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'gets', 'ordering', 'deposit'],
    description:
      'What you sell, such as wedding cakes or classes. Each has its own place in the menu, under Orders, Products and Emails.',
  },
  defaultSort: 'position',
  access: staffOnlyAccess,
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        const asks = (type: typeof doc) => [...(type?.uses ?? [])].sort().join()
        if (operation === 'create' || asks(doc) === asks(previousDoc)) return
        // Each product keeps a copy of what its type has.
        const { docs } = await req.payload.find({
          collection: 'products',
          where: { type: { equals: doc.id } },
          select: {},
          depth: 0,
          pagination: false,
          req,
        })
        for (const { id } of docs) {
          await req.payload.db.updateOne({
            collection: 'products',
            id,
            data: { rules: { gets: doc.gets, uses: doc.uses ?? [] } },
            req,
          })
        }
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const where = { type: { equals: id } }
        for (const collection of ['products', 'orders'] as const) {
          const { totalDocs } = await req.payload.count({ collection, where, req })
          if (!totalDocs) continue
          throw new APIError(
            `There are ${collection} of this type, so it cannot be deleted. Tick "No longer used" instead.`,
            400,
            null,
            true,
          )
        }
      },
    ],
  },
  endpoints: [
    {
      path: '/:id/example/:kind',
      method: 'post',
      handler: async (req) => {
        if (!req.user) return Response.json({ message: 'Please sign in again.' }, { status: 401 })
        const kind = String(req.routeParams!.kind)
        if (!Object.hasOwn(customerEmails, kind)) return new Response(null, { status: 404 })
        const type = Number(req.routeParams!.id)
        return Response.json({ message: await exampleEmail(req.payload, kind as EmailKind, type) })
      },
    },
  ],
  fields: [
    seedKey,
    {
      name: 'name',
      type: 'text',
      required: true,
      label: 'Name',
      admin: { placeholder: 'Cake stand hire' },
    },
    {
      name: 'gets',
      type: 'select',
      required: true,
      label: 'How do people get it?',
      options: options(gets),
      validate: async (value: unknown, { id, previousValue, req }: any) => {
        if (!value) return 'Choose how people get it'
        if (!id || !previousValue || value === previousValue || !req?.payload) return true
        const where = { type: { equals: id } }
        const { totalDocs } = await req.payload.count({ collection: 'products', where, req })
        return !totalDocs || 'This cannot change while there are products of this type'
      },
      admin: { description: 'This cannot be changed once there are products of this type' },
    },
    {
      name: 'ordering',
      type: 'select',
      label: 'How do they order it?',
      defaultValue: () => 'website',
      options: options(orderings),
      admin: { description: 'Can be changed on each product' },
    },
    {
      name: 'booking',
      type: 'select',
      label: 'How do people come?',
      options: options(bookings),
      admin: { condition: only('class'), description: 'Can be changed on each product' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'ways',
          type: 'select',
          hasMany: true,
          label: 'Collection or delivery?',
          options: options(ways),
          admin: {
            condition: only('item'),
            description: 'Choose both to let the customer pick. Can be changed on each product.',
          },
        },
        {
          name: 'delivery',
          type: 'number',
          min: 0,
          label: 'Delivery usually costs',
          admin: {
            condition: (data) => data?.gets === 'item' && data.ways?.includes('deliver'),
            description: 'In euro. Type 0 if it is free.',
          },
          validate: (value: unknown, { data }: { data: unknown }) => {
            const type = data as { gets?: string; ways?: string[] | null }
            if (type.gets !== 'item' || !type.ways?.includes('deliver')) return true
            return (typeof value === 'number' && value >= 0) || 'Add what it costs, or 0'
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'deposit',
          type: 'number',
          min: 0,
          label: 'Usual deposit',
          admin: {
            condition: only('item', 'class'),
            description: 'In euro. Left empty, everything is paid at once.',
          },
        },
        {
          name: 'balanceBefore',
          type: 'number',
          min: 0,
          max: 365,
          label: 'Days before that the rest is due',
          admin: {
            condition: only('item', 'class'),
            description: 'Left empty, it is due on the day itself',
          },
        },
        {
          name: 'notice',
          type: 'number',
          min: 0,
          label: 'Usual days’ notice you need',
          admin: { condition: only('item') },
        },
      ],
    },
    {
      name: 'uses',
      type: 'select',
      hasMany: true,
      label: 'What can its products have?',
      options: options(uses),
      filterOptions: ({ options }) =>
        options.filter((option) => typeof option === 'string' || option.value !== 'stock'),
      hooks: {
        beforeValidate: [
          ({ value }) => (Array.isArray(value) ? value.filter((use) => use !== 'stock') : value),
        ],
      },
      admin: {
        condition: only('item', 'class', 'download'),
        description: 'Choices are such as a flavour or a gift box',
      },
    },
    {
      name: 'emailsHere',
      type: 'ui',
      admin: { components: { Field: '/components/admin/types/Anchor#Anchor' } },
    },
    {
      name: 'emails',
      type: 'group',
      label: 'Emails for this type',
      admin: {
        description:
          'Only fill in what should be different from the general ones under Emails. The same places, such as {name}, work here.',
      },
      fields: (Object.keys(customerEmails) as EmailKind[]).map(email),
    },
    {
      name: 'position',
      type: 'number',
      label: 'Place in the menu',
      admin: { position: 'sidebar', description: '1 comes first. New orders start as the first.' },
    },
    {
      name: 'retired',
      type: 'checkbox',
      label: 'No longer used',
      admin: {
        position: 'sidebar',
        description: 'Leaves it out of the menu and of new products and orders',
      },
    },
  ],
}
