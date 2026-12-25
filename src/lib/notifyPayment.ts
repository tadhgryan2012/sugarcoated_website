import type { Payload, PayloadRequest } from 'payload'

import { canEmail } from './mailbox'
import { tell } from './notify'
import { euro, sums } from './orders'
import { siteAddress } from './stripe'

/** Tells the admin that a payment came in, for one order or some that were paid together. */
export async function notify(
  payload: Payload,
  ids: number[],
  amount: number,
  req?: Partial<PayloadRequest>,
) {
  if (!ids.length || !(await canEmail(payload))) return
  const found = await payload.find({
    collection: 'orders',
    where: { id: { in: ids } },
    sort: 'id',
    depth: 1,
    pagination: false,
    req,
  })
  const lines: string[] = []
  for (const order of found.docs) {
    const where = { order: { equals: order.id } }
    const { docs } = await payload.find({ collection: 'payments', where, pagination: false, req })
    const { owed, total } = sums(order, docs)
    lines.push(
      '',
      `${order.title}${total === null ? '' : owed ? `. Still owed: ${euro(owed)}` : '. Nothing more is owed'}`,
      `${siteAddress()}/admin/collections/orders/${order.id}`,
    )
  }
  const customer = found.docs[0]?.customer
  const person = typeof customer === 'object' ? customer : null
  const paid = amount ? `${euro(amount)} paid` : 'A new order'
  await tell(payload, {
    subject: `${paid}: ${found.docs.map(({ title }) => title).join(', ')}`,
    replyTo: person?.email ?? undefined,
    text: [`${paid}, by ${person?.name ?? 'someone'}.`, ...lines].join('\n'),
  })
}
