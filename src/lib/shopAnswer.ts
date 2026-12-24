import type { Payload } from 'payload'

import { ShopError } from './basket'

/** Runs something a customer asked for, and says in words what went wrong if it did. */
export async function shopAnswer(payload: Payload, work: () => Promise<object>) {
  try {
    return Response.json(await work())
  } catch (error) {
    if (error instanceof ShopError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    payload.logger.error({ err: error }, 'Something in the shop did not work')
    const message = 'That did not work. Please try again, or contact Lisa.'
    return Response.json({ error: message }, { status: 500 })
  }
}
