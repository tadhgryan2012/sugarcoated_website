import { getPayload } from 'payload'

import { downloadsOf } from '@/lib/downloads'
import { orderByToken } from '@/lib/payments'
import { readPrivateFile } from '@/lib/storage'
import config from '@/payload.config'

type Props = { params: Promise<{ token: string; file: string }> }

/** A file that was bought. The order's own address is what shows that it was. */
export async function GET(_req: Request, { params }: Props) {
  const { token, file } = await params
  const payload = await getPayload({ config })
  const order = await orderByToken(payload, token)
  const found = order && (await downloadsOf(payload, order)).find(({ id }) => id === Number(file))
  if (!found?.filename) return new Response('Not found', { status: 404 })

  return new Response(await readPrivateFile(found.filename), {
    headers: {
      'content-type': 'application/octet-stream',
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(found.filename)}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}
