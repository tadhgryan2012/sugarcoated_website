import type { Payload } from 'payload'

import { customerFor } from './customers'
import { contactOf, kindOf } from './enquiry'
import { orderKinds } from './orders'

/** Starts an order from an enquiry, or gives the one that was already made from it. */
export async function orderFromEnquiry(payload: Payload, id: number): Promise<number> {
  const entry = await payload.findByID({ collection: 'form-entries', id, depth: 0 })
  if (entry.order) return entry.order as number

  const answers = entry.answers ?? []
  const contact = contactOf(answers)
  const kind = kindOf(entry.form)
  const customer = await customerFor(payload, { ...contact, name: contact.name ?? entry.summary! })
  const order = await payload.create({
    collection: 'orders',
    data: {
      title: kind === 'other' ? (entry.form ?? 'Enquiry') : orderKinds[kind].label,
      customer,
      kind,
      wanted: contact.wanted,
      details: answers
        .filter((a) => a.answer)
        .map((a) => `${a.question}: ${a.answer}`)
        .join('\n'),
    },
  })
  await payload.update({
    collection: 'form-entries',
    id,
    data: { order: order.id, customer, status: 'ordered' },
  })
  return order.id
}
