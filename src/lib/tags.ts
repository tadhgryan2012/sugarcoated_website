import type { Payload, PayloadRequest } from 'payload'

import type { Order, Tag } from '@/payload-types'

type Req = Partial<PayloadRequest>

export const idOf = (value: unknown) =>
  typeof value === 'object' && value ? (value as { id: number }).id : (value as number)

/** Gives or takes one tag. The others that someone has stay. */
export async function setTag(
  payload: Payload,
  person: number,
  tag: number,
  on: boolean,
  req?: Req,
) {
  const found = await payload.findByID({
    collection: 'customers',
    id: person,
    depth: 0,
    disableErrors: true,
    req,
  })
  if (!found) return false
  const now = (found.tags ?? []).map(idOf)
  if (now.includes(tag) === on) return true
  const tags = on ? [...now, tag] : now.filter((other) => other !== tag)
  await payload.update({ collection: 'customers', id: person, data: { tags }, depth: 0, req })
  return true
}

/** Gives a customer the tags that go with an order they have just made. */
export async function tagForOrder(req: PayloadRequest, order: Order, before?: Order) {
  if (!order.customer || !order.kind || order.progress === 'cancelled') return
  // Not at every change of the order, so that a tag that was taken away stays away.
  if (before && idOf(before.customer) === idOf(order.customer) && before.kind === order.kind) return
  const { docs } = await req.payload.find({
    collection: 'tags',
    where: { adds: { equals: order.kind } },
    depth: 0,
    pagination: false,
    req,
  })
  for (const { id } of docs) await setTag(req.payload, idOf(order.customer), id, true, req)
}

/** Those who had such an order already get the tag too, when it is first set to do so. */
export async function tagEarlier(payload: Payload, tag: Tag, req?: Req) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { kind: { equals: tag.adds }, progress: { not_equals: 'cancelled' } },
    depth: 0,
    pagination: false,
    req,
  })
  const people = new Set(docs.flatMap(({ customer }) => (customer ? [idOf(customer)] : [])))
  for (const person of people) await setTag(payload, person, tag.id, true, req)
}

/** What there is to start with. More are made in the admin, and these can be changed there too. */
export async function startingTags(payload: Payload) {
  if ((await payload.count({ collection: 'tags' })).totalDocs) return 0
  await payload.create({ collection: 'tags', data: { name: 'Members' } })
  await payload.create({ collection: 'tags', data: { name: 'Workshops', adds: 'class' } })
  return 2
}
