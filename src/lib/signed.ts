import crypto from 'crypto'

const signature = (what: string) =>
  crypto
    .createHmac('sha256', process.env.PAYLOAD_SECRET || '')
    .update(`link ${what}`)
    .digest('hex')
    .slice(0, 32)

/** The end of an address that only this site can have made, such as one to stop newsletters. */
export function signed(values: Record<string, string | number>) {
  const query = new URLSearchParams(
    Object.entries(values).map(([name, value]) => [name, String(value)]),
  )
  query.sort()
  return `${query}&key=${signature(query.toString())}`
}

/** What such an address says, or nothing if it was changed or made up. */
export function readSigned(address: string): Record<string, string> | null {
  const query = new URL(address, 'http://localhost').searchParams
  const key = Buffer.from(query.get('key') ?? '')
  query.delete('key')
  query.sort()
  const right = Buffer.from(signature(query.toString()))
  return key.length === right.length && crypto.timingSafeEqual(key, right)
    ? Object.fromEntries(query)
    : null
}
