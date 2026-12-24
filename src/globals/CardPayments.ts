import type { FieldAccess, GlobalConfig, PayloadRequest } from 'payload'

import { signedIn } from '../access'
import { connect, disconnect } from '../lib/stripe'

// Only the site's own code reads or sets these: not even someone signed in sees a key again.
const never: FieldAccess = () => false
const secret = { access: { read: never, update: never }, admin: { hidden: true } }
const fixed = { access: { update: never }, admin: { hidden: true } }

const staff = (work: (req: PayloadRequest) => Promise<Response>) => (req: PayloadRequest) =>
  req.user ? work(req) : Response.json({ error: 'Please sign in again.' }, { status: 401 })

export const CardPayments: GlobalConfig = {
  slug: 'card-payments',
  label: 'Card payments',
  access: { read: signedIn, update: signedIn },
  admin: {
    group: 'Settings',
    components: {
      elements: { SaveButton: '/components/admin/orders/Nothing#Nothing' },
    },
  },
  endpoints: [
    {
      path: '/connect',
      method: 'post',
      handler: staff(async (req) => {
        const { key } = ((await req.json?.().catch(() => null)) ?? {}) as { key?: unknown }
        const error = await connect(req.payload, String(key ?? ''))
        return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true })
      }),
    },
    {
      path: '/disconnect',
      method: 'post',
      handler: staff(async (req) => {
        await disconnect(req.payload)
        return Response.json({ ok: true })
      }),
    },
  ],
  fields: [
    {
      name: 'connection',
      type: 'ui',
      admin: { components: { Field: '/components/admin/orders/StripeKey#StripeKey' } },
    },
    { name: 'key', type: 'text', ...secret },
    { name: 'webhookKey', type: 'text', ...secret },
    { name: 'webhookId', type: 'text', ...secret },
    { name: 'ending', type: 'text', ...fixed },
    { name: 'real', type: 'checkbox', ...fixed },
  ],
}
