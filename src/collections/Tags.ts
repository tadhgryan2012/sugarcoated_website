import type { CollectionConfig, PayloadRequest } from 'payload'

import { staffOnlyAccess } from '../access'
import { typeByKey } from '../lib/productTypes'
import { idOf, setTag, tagEarlier } from '../lib/tags'

/** A group of customers, such as those who come to classes. Someone can be in any number. */
export const Tags: CollectionConfig = {
  slug: 'tags',
  labels: { singular: 'Tag', plural: 'Tags' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'updatedAt'],
    description:
      'Groups of customers, for example Members or Workshops. A newsletter can go to some of them only.',
  },
  defaultSort: 'name',
  access: staffOnlyAccess,
  hooks: {
    beforeChange: [
      async ({ data, req }) => {
        if (!data.adds) return data
        // From before there were types.
        const keys: Record<string, string[]> = { product: ['shop'], class: ['class', 'private'] }
        const found = await Promise.all(
          (keys[data.adds] ?? [data.adds]).map((key) => typeByKey(req.payload, key, req)),
        )
        return { ...data, adds: null, types: found.flatMap((type) => type?.id ?? []) }
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, context }) => {
        const before = (previousDoc?.types ?? []).map(idOf)
        const added = (doc.types ?? []).map(idOf).filter((id: number) => !before.includes(id))
        if (added.length && !context.quiet) await tagEarlier(req.payload, doc, added, req)
      },
    ],
  },
  endpoints: [
    {
      path: '/:id/people',
      method: 'get',
      handler: async (req: PayloadRequest) => {
        if (!req.user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
        const id = Number(req.routeParams?.id)
        const { docs } = await req.payload.find({
          collection: 'customers',
          sort: 'name',
          depth: 0,
          pagination: false,
        })
        return Response.json(
          docs.map(({ id: customer, name, email, newsletter, tags }) => ({
            id: customer,
            name,
            email,
            newsletter: Boolean(newsletter && email),
            tagged: Boolean(tags?.some((tag) => idOf(tag) === id)),
          })),
        )
      },
    },
    {
      path: '/:id/people',
      method: 'post',
      handler: async (req: PayloadRequest) => {
        if (!req.user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
        const id = Number(req.routeParams?.id)
        const { customer, on } = ((await req.json?.()) ?? {}) as { customer?: number; on?: boolean }
        const tag = await req.payload.findByID({ collection: 'tags', id, disableErrors: true })
        if (!tag || !(await setTag(req.payload, Number(customer), id, Boolean(on)))) {
          return Response.json({ error: 'Not found' }, { status: 404 })
        }
        return Response.json({ ok: true })
      },
    },
  ],
  fields: [
    { name: 'name', type: 'text', required: true, unique: true, label: 'Name' },
    {
      name: 'types',
      type: 'relationship',
      relationTo: 'product-types',
      hasMany: true,
      label: 'Give this tag automatically to anyone who orders',
      admin: {
        description:
          'For example Classes and events. Left empty, you choose who has it. If you untick someone below, they get it again with their next order.',
      },
    },
    // The fixed kinds there were before. Kept so that older tags can be given a type.
    {
      name: 'adds',
      type: 'select',
      options: ['cake', 'wedding', 'party', 'class', 'product', 'other'],
      admin: { hidden: true },
    },
    {
      name: 'people',
      type: 'ui',
      admin: { components: { Field: '/components/admin/tags/People#People' } },
    },
  ],
}
