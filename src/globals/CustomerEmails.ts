import type { Field, GlobalConfig } from 'payload'

import { signedIn } from '../access'
import { exampleEmail } from '../lib/customerEmails'
import { customerEmails, type EmailKind, places } from '../lib/emailWords'

const group = (kind: EmailKind): Field => {
  const email = customerEmails[kind]
  return {
    name: kind,
    type: 'group',
    label: email.name,
    admin: { description: email.about },
    fields: [
      ...(kind === 'link'
        ? []
        : [
            {
              name: 'on',
              type: 'checkbox',
              label: 'Send this email',
              // Reminders wait until the owner wants them.
              defaultValue: kind === 'receipt',
            } as Field,
          ]),
      ...('days' in email
        ? [
            {
              name: 'days',
              type: 'number',
              label: 'How many days before',
              min: 0,
              max: 60,
              defaultValue: email.days,
            } as Field,
          ]
        : []),
      { name: 'subject', type: 'text', label: 'Subject', defaultValue: email.subject },
      {
        name: 'message',
        type: 'textarea',
        label: 'Message',
        defaultValue: email.message,
        admin: { rows: 12 },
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

export const CustomerEmails: GlobalConfig = {
  slug: 'customer-emails',
  label: 'Emails',
  access: { read: signedIn, update: signedIn },
  admin: {
    description: `These are for everything. A type of product can have its own: open it in the menu, under Emails. The site fills these in: ${Object.entries(
      places,
    )
      .map(([place, meaning]) => `${place} ${meaning}`)
      .join(', ')}.`,
  },
  endpoints: [
    {
      path: '/example/:kind',
      method: 'post',
      handler: async (req) => {
        if (!req.user) return Response.json({ message: 'Please sign in again.' }, { status: 401 })
        const kind = String(req.routeParams!.kind)
        if (!Object.hasOwn(customerEmails, kind)) return new Response(null, { status: 404 })
        return Response.json({ message: await exampleEmail(req.payload, kind as EmailKind) })
      },
    },
  ],
  fields: (Object.keys(customerEmails) as EmailKind[]).map(group),
}
