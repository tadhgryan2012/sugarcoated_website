import { randomBytes } from 'crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { sums } from '../lib/orders'
import { checkOpen, closeOpen, paymentsOf } from '../lib/payments'
import { siteAddress, stripeFor } from '../lib/stripe'

/** Nobody can guess it, so having the link is what lets a customer see and pay their order. */
export const newToken = () => randomBytes(24).toString('base64url')

const staff =
  (work: (req: PayloadRequest, id: number) => Promise<Response>) => (req: PayloadRequest) =>
    req.user
      ? work(req, Number(req.routeParams!.id))
      : Response.json({ error: 'Please sign in again.' }, { status: 401 })

const find = (req: PayloadRequest, id: number) =>
  req.payload.findByID({ collection: 'orders', id, depth: 0 })

export const orderEndpoints: Endpoint[] = [
  {
    path: '/:id/money',
    method: 'get',
    handler: staff(async (req, id) => {
      const order = await find(req, id)
      // Picks up a payment that Stripe could not tell us about, as on your own computer.
      await checkOpen(req.payload, order).catch((error) =>
        req.payload.logger.error({ err: error }, 'Stripe could not be asked about a payment'),
      )
      const payments = await paymentsOf(req.payload, id)
      return Response.json({
        sums: sums(order, payments),
        payments,
        link: `${siteAddress()}/pay/${order.token}`,
        cards: Boolean(await stripeFor(req.payload)),
      })
    }),
  },
  {
    path: '/:id/new-link',
    method: 'post',
    handler: staff(async (req, id) => {
      await closeOpen(req.payload, await find(req, id))
      await req.payload.update({ collection: 'orders', id, data: { token: newToken() } })
      return Response.json({ ok: true })
    }),
  },
]
