import { getPayload } from 'payload'
import config from '@/payload.config'
import { stripe } from '@/lib/stripe'

export async function POST(req: Request) {
  const id = String((await req.formData()).get('id'))
  const payload = await getPayload({ config })
  const product = await payload.findByID({ collection: 'products', id })
  if (typeof product.price !== 'number') return new Response('Not for sale', { status: 409 })
  if (product.stock === 0) return new Response('Sold out', { status: 409 })

  const url = process.env.NEXT_PUBLIC_URL || 'http://localhost:3000'
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(product.price * 100),
          product_data: { name: product.name },
        },
      },
    ],
    metadata: { productId: String(product.id) },
    success_url: `${url}/shop?paid=1`,
    cancel_url: `${url}/shop`,
  })
  return Response.redirect(session.url!, 303)
}
