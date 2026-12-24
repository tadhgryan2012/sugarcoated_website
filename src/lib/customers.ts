import type { Payload, PayloadRequest } from 'payload'

type Person = { name?: string; email?: string | null; phone?: string }

/** The customer with this email address, or a new one. */
export async function customerFor(
  payload: Payload,
  { name, email, phone }: Person,
  req?: Partial<PayloadRequest>,
): Promise<number> {
  const address = email?.trim().toLowerCase()
  if (address) {
    const where = { email: { equals: address } }
    const [known] = (
      await payload.find({ collection: 'customers', where, limit: 1, depth: 0, req })
    ).docs
    if (known) return known.id
  }
  const data = { name: name || address || 'No name given', email: address, phone }
  return (await payload.create({ collection: 'customers', data, req })).id
}
