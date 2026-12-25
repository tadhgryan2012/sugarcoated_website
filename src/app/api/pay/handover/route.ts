import { getPayload } from 'payload'

import { chooseHandover } from '@/lib/payments'
import { siteAddress } from '@/lib/stripe'
import config from '@/payload.config'

/** The customer chooses to collect an order or have it delivered. */
export async function POST(req: Request) {
  const form = await req.formData()
  const token = String(form.get('token'))
  const page = `${siteAddress()}/pay/${encodeURIComponent(token)}`
  const payload = await getPayload({ config })
  try {
    const way = form.get('handover') === 'deliver' ? 'deliver' : 'collect'
    const address = String(form.get('address') ?? '').trim()
    const problem = await chooseHandover(payload, token, way, address)
    return Response.redirect(problem ? `${page}?problem=${problem}` : page, 303)
  } catch (error) {
    payload.logger.error({ err: error }, 'A choice of collection or delivery could not be kept')
    return Response.redirect(`${page}?problem=choice`, 303)
  }
}
