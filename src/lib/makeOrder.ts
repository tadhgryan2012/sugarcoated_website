import type { Payload } from 'payload'

import { customerFor } from './customers'
import { contactOf, kindOf } from './enquiry'
import { orderStart, typeByKey, type TypeKey } from './productTypes'

const titles: Partial<Record<TypeKey, string>> = {
  cake: 'Celebration cake',
  wedding: 'Wedding cake',
  party: 'Party',
  private: 'Class or workshop',
}

/** Starts an order from an enquiry, or gives the one that was already made from it. */
export async function orderFromEnquiry(payload: Payload, id: number): Promise<number> {
  const entry = await payload.findByID({ collection: 'form-entries', id, depth: 0 })
  if (entry.order) return entry.order as number

  const answers = entry.answers ?? []
  const contact = contactOf(answers)
  const key = kindOf(entry.form)
  const type = key && (await typeByKey(payload, key))
  const customer = await customerFor(payload, { ...contact, name: contact.name ?? entry.summary! })
  const order = await payload.create({
    collection: 'orders',
    data: {
      title: key ? titles[key] : (entry.form ?? 'Enquiry'),
      customer,
      type: type ? type.id : null,
      ...orderStart(type),
      wanted: contact.wanted,
      pictures: entry.pictures,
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
