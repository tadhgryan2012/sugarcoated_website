import { randomBytes } from 'crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { emailCustomer } from '../lib/customerEmails'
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
      const emails = await req.payload.find({
        collection: 'sent-emails',
        where: { order: { equals: id } },
        sort: '-createdAt',
        limit: 10,
        depth: 0,
      })
      return Response.json({
        emails: emails.docs.map(({ id, subject, createdAt, state }) => ({
          id,
          subject,
          createdAt,
          state,
        })),
        sums: sums(order, payments),
        payments,
        link: `${siteAddress()}/pay/${order.token}`,
        cards: Boolean(await stripeFor(req.payload)),
      })
    }),
  },
  {
    path: '/:id/email-link',
    method: 'post',
    handler: staff(async (req, id) => {
      const outcome = await emailCustomer(req.payload, id, 'link', `link-${id}-${Date.now()}`)
      const said = {
        sent: 'Sent.',
        none: 'The site has no email account to send from yet, so nothing was sent. Add one under Emails, Your email account.',
        'no address': 'Add the customer’s email address first, and save.',
        already: 'It was just sent.',
        failed: 'The email could not be sent. Please check the email account.',
      }[outcome]
      return outcome === 'sent'
        ? Response.json({ message: said })
        : Response.json({ error: said }, { status: 400 })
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
