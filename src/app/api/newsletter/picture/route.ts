import { getPayload } from 'payload'
import sharp from 'sharp'

import { parseCrop } from '@/lib/crop'
import { readSigned } from '@/lib/signed'
import { readStored } from '@/lib/storage'
import config from '@/payload.config'

/** A picture for in an email, trimmed and made smaller. Only for addresses the site has made. */
export async function GET(req: Request) {
  const asked = readSigned(req.url)
  if (!asked?.id) return new Response(null, { status: 404 })
  const payload = await getPayload({ config })
  const media = await payload.findByID({
    collection: 'media',
    id: Number(asked.id),
    disableErrors: true,
  })
  if (!media?.filename) return new Response(null, { status: 404 })
  // One that moves would stand still otherwise.
  if (media.mimeType === 'image/gif') {
    return new Response(null, { status: 302, headers: { location: media.url! } })
  }

  const { data, info } = await sharp(await readStored('media', media.filename))
    .rotate()
    .toBuffer({ resolveWithObject: true })
  const [top, right, bottom, left] = parseCrop(asked.crop) ?? [0, 0, 0, 0]
  const width = Math.max(1, Math.round(info.width * (1 - left - right)))
  const height = Math.max(1, Math.round(info.height * (1 - top - bottom)))
  const wanted = Math.min(Number(asked.width), width)
  const ratio = Number(asked.ratio) / 1000
  const picture = sharp(data)
    .extract({
      left: Math.min(Math.round(info.width * left), info.width - width),
      top: Math.min(Math.round(info.height * top), info.height - height),
      width,
      height,
    })
    .resize(ratio ? { width: wanted, height: Math.round(wanted / ratio) } : { width: wanted })
  const clear = info.channels === 4
  const bytes = clear
    ? await picture.png({ palette: true }).toBuffer()
    : await picture.jpeg({ quality: 80 }).toBuffer()
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': clear ? 'image/png' : 'image/jpeg',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  })
}
