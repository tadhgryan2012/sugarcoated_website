import type { CollectionConfig, PayloadRequest } from 'payload'

import { signedIn } from '../access'
import { rows } from '../fields/rows'
import {
  newsletterPage,
  newsletterReaders,
  newsletterStatus,
  retryNewsletter,
  startNewsletter,
  testNewsletter,
} from '../lib/newsletters'

const nobody = () => false

const forStaff = (work: (req: PayloadRequest, id: number) => Promise<Response>) => {
  return async (req: PayloadRequest) => {
    if (!req.user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
    const id = Number(req.routeParams?.id)
    return Number.isInteger(id) ? work(req, id) : new Response(null, { status: 404 })
  }
}

export const Newsletters: CollectionConfig = {
  slug: 'newsletters',
  labels: { singular: 'Newsletter', plural: 'Newsletters' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'state', 'sentAt'],
    description:
      'Emails to everyone who signed up. To use an old one again, open it and choose Duplicate.',
  },
  defaultSort: '-createdAt',
  access: {
    create: signedIn,
    read: signedIn,
    // What people were sent stays as it was.
    update: ({ req }) => (req.user ? { state: { equals: 'draft' } } : false),
    delete: signedIn,
  },
  hooks: {
    beforeChange: [
      // A new one is never sent yet, also when it is made from one that was.
      ({ data, operation }) =>
        operation === 'create' ? { ...data, state: 'draft', sentAt: null, problem: null } : data,
    ],
    beforeDelete: [
      ({ id, req }) =>
        req.payload.delete({
          collection: 'newsletter-sends',
          where: { newsletter: { equals: id } },
          req,
        }),
    ],
  },
  endpoints: [
    {
      path: '/:id/email',
      method: 'get',
      handler: forStaff(
        async ({ payload }, id) =>
          new Response(await newsletterPage(payload, id), {
            headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
          }),
      ),
    },
    {
      path: '/:id/status',
      method: 'get',
      handler: forStaff(async ({ payload }, id) =>
        Response.json(await newsletterStatus(payload, id)),
      ),
    },
    {
      path: '/:id/readers',
      method: 'get',
      handler: forStaff(async ({ payload }, id) =>
        Response.json(await newsletterReaders(payload, id)),
      ),
    },
    {
      path: '/:id/test',
      method: 'post',
      handler: forStaff(async ({ payload }, id) =>
        Response.json({ message: await testNewsletter(payload, id) }),
      ),
    },
    {
      path: '/:id/send',
      method: 'post',
      handler: forStaff(async ({ payload }, id) => {
        await startNewsletter(payload, id)
        return Response.json({ ok: true })
      }),
    },
    {
      path: '/:id/again',
      method: 'post',
      handler: forStaff(async ({ payload }, id) => {
        await retryNewsletter(payload, id)
        return Response.json({ ok: true })
      }),
    },
  ],
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Subject',
      admin: { description: 'What people see in their inbox before they open it' },
    },
    {
      name: 'audience',
      type: 'select',
      label: 'Who gets it',
      defaultValue: () => 'everyone',
      options: [
        { label: 'Everyone who signed up', value: 'everyone' },
        { label: 'Only those with some tags', value: 'tags' },
      ],
    },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
      label: 'With any of these tags',
      admin: {
        condition: (data) => data?.audience === 'tags',
        description: 'Only those who signed up for the newsletter get it, whatever their tags.',
      },
    },
    {
      name: 'state',
      type: 'select',
      label: 'Sent?',
      options: [
        { label: 'Not sent yet', value: 'draft' },
        { label: 'Being sent', value: 'sending' },
        { label: 'Sent', value: 'sent' },
      ],
      access: { create: nobody, update: nobody },
      admin: { condition: nobody },
    },
    {
      name: 'sentAt',
      type: 'date',
      label: 'Sent on',
      access: { create: nobody, update: nobody },
      admin: { condition: nobody },
    },
    {
      name: 'problem',
      type: 'text',
      access: { create: nobody, update: nobody },
      admin: { condition: nobody, disableListColumn: true, disableListFilter: true },
    },
    {
      name: 'send',
      type: 'ui',
      admin: { components: { Field: '/components/admin/newsletters/Send#Send' } },
    },
    // Written in the page editor. Left out of the form, so that saving there cannot undo it.
    { ...rows, admin: { disabled: true } },
  ],
}

/** Who was sent which, so that nobody gets the same one twice. */
export const NewsletterSends: CollectionConfig = {
  slug: 'newsletter-sends',
  admin: { hidden: true },
  access: { create: nobody, read: signedIn, update: nobody, delete: nobody },
  fields: [
    { name: 'newsletter', type: 'relationship', relationTo: 'newsletters', index: true },
    { name: 'customer', type: 'relationship', relationTo: 'customers' },
    { name: 'state', type: 'select', options: ['sending', 'sent', 'failed'] },
    { name: 'key', type: 'text', unique: true },
    // The first time that the site noticed.
    { name: 'openedAt', type: 'date' },
  ],
}
