import type { CollectionConfig } from 'payload'

import { signedIn } from '../access'

const nobody = () => false

/** Every email to a customer, so that none is sent twice and you can see what was said. */
export const SentEmails: CollectionConfig = {
  slug: 'sent-emails',
  labels: { singular: 'Sent email', plural: 'Sent emails' },
  admin: {
    group: 'Orders',
    useAsTitle: 'subject',
    defaultColumns: ['subject', 'to', 'createdAt', 'state'],
    description:
      'What the site has emailed to customers. Change the wording under Customer emails.',
  },
  access: { create: nobody, read: signedIn, update: nobody, delete: signedIn },
  fields: [
    { name: 'to', type: 'text', label: 'To' },
    { name: 'subject', type: 'text', label: 'Subject' },
    { name: 'text', type: 'textarea', label: 'Message', admin: { rows: 14 } },
    {
      name: 'state',
      type: 'select',
      label: 'Sent?',
      options: [
        { label: 'Sending', value: 'sending' },
        { label: 'Sent', value: 'sent' },
        { label: 'Not sent: the site has no email account yet', value: 'none' },
      ],
    },
    { name: 'order', type: 'relationship', relationTo: 'orders', label: 'Order', index: true },
    // What it was for. Two of the same cannot be made.
    { name: 'key', type: 'text', unique: true, admin: { hidden: true } },
  ],
}
