import type { Payload, PayloadRequest } from 'payload'

import type { Order, Tag } from '@/payload-types'

import { idOf, typeByKey } from './productTypes'

export { idOf }

type Req = Partial<PayloadRequest>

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
  if (!order.customer || !order.type || order.progress === 'cancelled') return
  // Not at every change of the order, so that a tag that was taken away stays away.
  const same = before && idOf(before.type) === idOf(order.type)
  if (same && idOf(before.customer) === idOf(order.customer)) return
  const { docs } = await req.payload.find({
    collection: 'tags',
    where: { types: { in: [idOf(order.type)] } },
    depth: 0,
    pagination: false,
    req,
  })
  for (const { id } of docs) await setTag(req.payload, idOf(order.customer), id, true, req)
}

/** Those who had such an order already get the tag too, when it is first set to do so. */
export async function tagEarlier(payload: Payload, tag: Tag, types: number[], req?: Req) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { type: { in: types }, progress: { not_equals: 'cancelled' } },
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
  const found = [await typeByKey(payload, 'class'), await typeByKey(payload, 'private')]
  const types = found.flatMap((type) => type?.id ?? [])
  await payload.create({ collection: 'tags', data: { name: 'Workshops', types } })
  return 2
}
