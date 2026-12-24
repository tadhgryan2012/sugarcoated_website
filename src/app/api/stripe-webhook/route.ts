import { getPayload } from 'payload'
import Stripe from 'stripe'

import { recordSession } from '@/lib/payments'
import { paymentEvents, webhookSecret } from '@/lib/stripe'
import config from '@/payload.config'

export async function POST(req: Request) {
  const payload = await getPayload({ config })
  const secret = await webhookSecret(payload)
  if (!secret) return new Response('Not set up', { status: 400 })
  let event: Stripe.Event
  try {
    const signature = req.headers.get('stripe-signature') ?? ''
    event = Stripe.webhooks.constructEvent(await req.text(), signature, secret)
  } catch {
    return new Response('Bad signature', { status: 400 })
  }
  if ((paymentEvents as readonly string[]).includes(event.type)) {
    // If this fails, Stripe is told so and sends the message again later.
    await recordSession(payload, event.data.object as Stripe.Checkout.Session)
  }
  return new Response('ok')
}
