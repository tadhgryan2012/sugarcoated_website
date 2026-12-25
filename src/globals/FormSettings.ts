import type { FieldAccess, GlobalConfig, PayloadRequest } from 'payload'

import { signedIn } from '../access'
import { connectMailbox, disconnectMailbox } from '../lib/mailbox'

// Only the site's own code sets these, and the password is never shown again.
const never: FieldAccess = () => false
const fixed = { access: { update: never }, admin: { hidden: true } }

const staff = (work: (req: PayloadRequest) => Promise<Response>) => (req: PayloadRequest) =>
  req.user ? work(req) : Response.json({ error: 'Please sign in again.' }, { status: 401 })

export const FormSettings: GlobalConfig = {
  slug: 'form-settings',
  label: 'Your email account',
  access: { read: signedIn, update: signedIn },
  endpoints: [
    {
      path: '/connect',
      method: 'post',
      handler: staff(async (req) => {
        const typed = (await req.json?.().catch(() => null)) ?? {}
        const error = await connectMailbox(req.payload, typed)
        return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true })
      }),
    },
    {
      path: '/disconnect',
      method: 'post',
      handler: staff(async (req) => {
        await disconnectMailbox(req.payload)
        return Response.json({ ok: true })
      }),
    },
  ],
  fields: [
    {
      name: 'sendTo',
      type: 'email',
      label: 'Where your emails arrive',
      admin: {
        description:
          'Enquiries, notices of payments and what customers answer go to this address. Enquiries are also kept under Enquiries.',
      },
    },
    {
      name: 'mailbox',
      type: 'ui',
      admin: { components: { Field: '/components/admin/orders/Mailbox#Mailbox' } },
    },
    { name: 'mailAddress', type: 'text', ...fixed },
    { name: 'mailServer', type: 'text', ...fixed },
    { name: 'mailPort', type: 'number', ...fixed },
    { name: 'mailUser', type: 'text', ...fixed },
    {
      name: 'mailPassword',
      type: 'text',
      access: { read: never, update: never },
      admin: { hidden: true },
    },
  ],
}
