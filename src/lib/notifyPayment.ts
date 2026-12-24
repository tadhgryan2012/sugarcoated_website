import type { Payload, PayloadRequest } from 'payload'

import { tell } from './notify'
import { euro, sums } from './orders'
import { siteAddress } from './stripe'

/** Tells the admin that a payment came in. */
export async function notify(
  payload: Payload,
  id: number,
  amount: number,
  req?: Partial<PayloadRequest>,
) {
  if (!process.env.SMTP_HOST) return
  const order = await payload.findByID({ collection: 'orders', id, depth: 1, req })
  const where = { order: { equals: id } }
  const { docs } = await payload.find({ collection: 'payments', where, pagination: false, req })
  const { owed, total } = sums(order, docs)
  const customer = typeof order.customer === 'object' ? order.customer : null
  await tell(payload, {
    subject: `${euro(amount)} paid: ${order.title}`,
    replyTo: customer?.email ?? undefined,
    text: [
      `${customer?.name ?? 'Someone'} paid ${euro(amount)} by card for "${order.title}".`,
      ...(total === null ? [] : [owed ? `Still owed: ${euro(owed)}.` : 'Nothing more is owed.']),
      '',
      `${siteAddress()}/admin/collections/orders/${id}`,
    ].join('\n'),
  })
}
