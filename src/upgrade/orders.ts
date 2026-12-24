import type { Payload } from 'payload'

/** The deposits anyone could open in the shop, and the page each was for. */
export const publicDeposits: Record<string, string> = {
  'celebration-cake-deposit-link': '/celebration-cakes',
  'party-deposit-link': '/birthday-parties-camps-classes',
  'wedding-cake-deposit-link': '/weddings',
  '1-1-private-class-2': '/adults-classes',
}

const toDeposit = new RegExp(`/product/(${Object.keys(publicDeposits).join('|')})/?$`)

type Row = { columns?: unknown } | null
// Pictures have a "columns" too: how many, not what is in them.
const holds = (row: Row) =>
  Array.isArray(row?.columns) && row.columns.some((column) => column.blocks?.length)

/** The rows without buttons that led to those deposits, or a row that held nothing else. */
export function withoutDeposits<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => !(item?.blockType === 'button' && toDeposit.test(item.href ?? '')))
      .map((item) => [item, withoutDeposits(item)])
      .filter(([before, after]) => !holds(before) || holds(after))
      .map(([, after]) => after) as T
  }
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, withoutDeposits(item)]),
  ) as T
}

/** Orders from before there was a place for payments get a name, a price and their payment. */
export async function completeOldOrders(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { token: { exists: false } },
    depth: 1,
    pagination: false,
  })
  for (const { id, title, product, total, email, stripeSessionId, createdAt } of docs) {
    const { customerFor } = await import('../lib/customers')
    const { newToken } = await import('../collections/orderEndpoints')
    await payload.update({
      collection: 'orders',
      id,
      data: {
        title: title || (typeof product === 'object' && product?.name) || 'Shop order',
        kind: 'product',
        price: total,
        progress: 'finished',
        token: newToken(),
        ...(email && { customer: await customerFor(payload, { email }) }),
      },
    })
    if (!total) continue
    await payload.create({
      collection: 'payments',
      data: {
        order: id,
        amount: total,
        how: 'website',
        date: createdAt,
        stripeSession: stripeSessionId,
      },
    })
  }
  return docs.length
}
