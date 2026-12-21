import { getPayload } from 'payload'
import config from '@/payload.config'
import { stripe } from '@/lib/stripe'

export async function POST(req: Request) {
  let event
  try {
    event = stripe().webhooks.constructEvent(
      await req.text(),
      req.headers.get('stripe-signature')!,
      process.env.STRIPE_WEBHOOK_SECRET!,
    )
  } catch {
    return new Response('Bad signature', { status: 400 })
  }
  if (event.type !== 'checkout.session.completed') return new Response('ok')

  const s = event.data.object
  if (s.payment_status !== 'paid') return new Response('ok')

  const payload = await getPayload({ config })
  const seen = await payload.find({ collection: 'orders', where: { stripeSessionId: { equals: s.id } } })
  if (seen.totalDocs) return new Response('ok')

  const product = await payload.findByID({ collection: 'products', id: s.metadata!.productId })
  await payload.create({
    collection: 'orders',
    data: {
      email: s.customer_details?.email,
      product: product.id,
      total: (s.amount_total ?? 0) / 100,
      stripeSessionId: s.id,
    },
  })
  if (typeof product.stock === 'number') {
    await payload.update({ collection: 'products', id: product.id, data: { stock: Math.max(0, product.stock - 1) } })
  }
  return new Response('ok')
}
