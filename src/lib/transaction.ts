import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

export type Req = Partial<PayloadRequest>

/** All of it is kept, or none of it. */
export async function together<T>(
  payload: Payload,
  req: Req | undefined,
  work: (req: Req) => Promise<T>,
) {
  if (req?.transactionID) return work(req)
  const transactionID = (await payload.db.beginTransaction()) ?? undefined
  try {
    const result = await work({ transactionID })
    if (transactionID) await payload.db.commitTransaction(transactionID)
    return result
  } catch (error) {
    if (transactionID) await payload.db.rollbackTransaction(transactionID)
    throw error
  }
}

/** Until the transaction ends, anyone else asking for the same thing waits. */
export async function hold(payload: Payload, req: Req, what: string) {
  const { sessions } = payload.db as unknown as {
    sessions: Record<string, { db: { execute: (query: unknown) => Promise<unknown> } }>
  }
  const id = String(await req.transactionID)
  await sessions[id].db.execute(sql`select pg_advisory_xact_lock(hashtext(${what}))`)
}
