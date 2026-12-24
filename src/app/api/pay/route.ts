import { getPayload } from 'payload'

import { PayError, startPayment } from '@/lib/payments'
import { siteAddress } from '@/lib/stripe'
import config from '@/payload.config'

export async function POST(req: Request) {
  const form = await req.formData()
  const token = String(form.get('token'))
  const page = `${siteAddress()}/pay/${encodeURIComponent(token)}`
  if (!form.get('terms')) return Response.redirect(`${page}?problem=terms`, 303)

  const payload = await getPayload({ config })
  try {
    const what = form.get('what') === 'deposit' ? 'deposit' : 'all'
    return Response.redirect(await startPayment(payload, token, what), 303)
  } catch (error) {
    if (!(error instanceof PayError)) {
      payload.logger.error({ err: error }, 'A payment could not be started')
    }
    const problem = error instanceof PayError ? error.problem : 'card'
    return Response.redirect(`${page}?problem=${problem}`, 303)
  }
}
