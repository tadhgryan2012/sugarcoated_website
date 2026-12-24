import type { Payload } from 'payload'

import type { Order, PrivateFile } from '@/payload-types'

import { sums } from './orders'
import { paymentsOf } from './payments'

/** The files that come with an order, once it is paid. */
export async function downloadsOf(payload: Payload, order: Order): Promise<PrivateFile[]> {
  const id = typeof order.product === 'object' ? order.product?.id : order.product
  if (!id) return []
  const product = await payload.findByID({
    collection: 'products',
    id,
    depth: 1,
    disableErrors: true,
  })
  if (product?.sells !== 'download') return []
  if (sums(order, await paymentsOf(payload, order.id)).state !== 'paid') return []
  return (product.files ?? []).filter((file) => typeof file === 'object')
}
