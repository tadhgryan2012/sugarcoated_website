import type { Payload } from 'payload'
import Stripe from 'stripe'

export const siteAddress = () =>
  (process.env.NEXT_PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '')

/** STRIPE_API points the tests at a stand-in for Stripe. */
const client = (key: string) => {
  const other = process.env.NODE_ENV !== 'production' && process.env.STRIPE_API
  const { hostname, port, protocol } = new URL(other || 'https://api.stripe.com')
  return new Stripe(key, {
    host: hostname,
    port: port || 443,
    protocol: protocol === 'http:' ? 'http' : 'https',
    maxNetworkRetries: 1,
    timeout: 15_000,
  })
}

// Also leaves out the example in .env.example, which is not a key.
const isKey = (key?: string) => /^[sr]k_(test|live)_\w{10,}$/.test(key ?? '')

const settings = (payload: Payload) =>
  payload.findGlobal({ slug: 'card-payments', overrideAccess: true })

/** Stripe with the key set in the admin or, failing that, in .env. Nothing if there is none. */
export async function stripeFor(payload: Payload): Promise<Stripe | null> {
  const { key } = await settings(payload)
  const chosen = key ? payload.decrypt(key) : process.env.STRIPE_SECRET_KEY
  return isKey(chosen) ? client(chosen!) : null
}

export async function webhookSecret(payload: Payload) {
  const { webhookKey } = await settings(payload)
  return webhookKey ? payload.decrypt(webhookKey) : process.env.STRIPE_WEBHOOK_SECRET
}

export const paymentEvents = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
] as const

/** Checks a key with Stripe and keeps it, encrypted. Gives a message if it cannot be used. */
export async function connect(payload: Payload, typed: string): Promise<string | null> {
  const key = typed.trim()
  if (/^pk_/.test(key)) {
    return 'That is the publishable key. Copy the secret key instead, which starts with sk_.'
  }
  if (!isKey(key)) {
    return 'That does not look like a Stripe key. It starts with sk_live_ or sk_test_.'
  }
  const stripe = client(key)
  try {
    await stripe.checkout.sessions.list({ limit: 1 })
  } catch (error) {
    if (error instanceof Stripe.errors.StripeAuthenticationError) {
      return 'Stripe does not accept that key. Copy it again from your Stripe account.'
    }
    if (error instanceof Stripe.errors.StripePermissionError) {
      return 'That key is not allowed to take payments. It needs "Checkout Sessions: Write".'
    }
    payload.logger.error({ err: error }, 'Stripe could not be reached')
    return 'Stripe could not be reached. Please try again.'
  }

  await disconnect(payload)
  // Only a real site can be told by Stripe about payments. Elsewhere the site asks Stripe.
  let webhook: Stripe.WebhookEndpoint | undefined
  if (siteAddress().startsWith('https://')) {
    try {
      webhook = await stripe.webhookEndpoints.create({
        url: `${siteAddress()}/api/stripe-webhook`,
        enabled_events: [...paymentEvents],
      })
    } catch (error) {
      payload.logger.error({ err: error }, 'Stripe messages could not be set up')
    }
  }
  await payload.updateGlobal({
    slug: 'card-payments',
    data: {
      key: payload.encrypt(key),
      webhookKey: webhook?.secret ? payload.encrypt(webhook.secret) : null,
      webhookId: webhook?.id ?? null,
      ending: key.slice(-4),
      real: key.includes('_live_'),
    },
  })
  return null
}

export async function disconnect(payload: Payload) {
  const { key, webhookId } = await settings(payload)
  if (key && webhookId) {
    await client(payload.decrypt(key))
      .webhookEndpoints.del(webhookId)
      .catch(() => {})
  }
  const data = { key: null, webhookKey: null, webhookId: null, ending: null, real: false }
  await payload.updateGlobal({ slug: 'card-payments', data })
}
