import type { Endpoint, PayloadRequest } from 'payload'

import { customerFor } from '../lib/customers'
import { day, sums } from '../lib/orders'
import { paymentsOf } from '../lib/payments'
import { booking } from '../lib/shop'
import { idOf } from '../lib/tags'

const staff =
  (work: (req: PayloadRequest, id: number) => Promise<Response>) => (req: PayloadRequest) =>
    req.user
      ? work(req, Number(req.routeParams!.id))
      : Response.json({ error: 'Please sign in again.' }, { status: 401 })

/** Who is coming to a class, and adding someone who booked another way. */
export const productEndpoints: Endpoint[] = [
  {
    path: '/:id/bookings',
    method: 'get',
    handler: staff(async (req, id) => {
      const { docs } = await req.payload.find({
        collection: 'orders',
        where: { product: { equals: id }, progress: { not_equals: 'cancelled' } },
        sort: 'createdAt',
        depth: 1,
        pagination: false,
      })
      const bookings = []
      for (const order of docs) {
        if (!order.session) continue
        const customer = typeof order.customer === 'object' ? order.customer : null
        const { owed, depositLeft } = sums(order, await paymentsOf(req.payload, order.id))
        bookings.push({
          id: order.id,
          session: order.session,
          date: day(order.dueDate),
          quantity: order.quantity ?? 1,
          name: customer?.name ?? 'No name',
          phone: customer?.phone,
          email: customer?.email,
          chosen: order.chosen,
          owed: owed || depositLeft,
        })
      }
      return Response.json({ bookings })
    }),
  },
  {
    path: '/:id/bookings',
    method: 'post',
    handler: staff(async (req, id) => {
      const typed = ((await req.json?.().catch(() => null)) ?? {}) as Record<string, unknown>
      const name = String(typed.name ?? '').trim()
      const quantity = Math.floor(Number(typed.quantity))
      if (!name) return Response.json({ error: 'Type a name.' }, { status: 400 })
      if (!(quantity >= 1 && quantity <= 100)) {
        return Response.json({ error: 'Type how many people.' }, { status: 400 })
      }
      const product = await req.payload.findByID({ collection: 'products', id, depth: 0 })
      const session = product.sessions?.find((item) => item.id === typed.session)
      if (!session) return Response.json({ error: 'Save the class first.' }, { status: 400 })
      const order = await req.payload.create({
        collection: 'orders',
        data: {
          title: product.name,
          type: idOf(product.type) ?? null,
          customer: await customerFor(req.payload, { name }),
          product: id,
          session: session.id,
          quantity,
          dueDate: session.date,
          dueTime: session.time,
          handover: 'attend',
          price: typeof product.price === 'number' ? product.price * quantity : undefined,
          deposit: booking(product) === 'website' ? (product.deposit ?? 0) * quantity : 0,
        },
      })
      return Response.json({ id: order.id })
    }),
  },
]
