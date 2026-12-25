import { randomBytes } from 'crypto'
import sharp from 'sharp'

const biggest = 15 * 1024 * 1024

/**
 * A picture from a visitor, made again as an ordinary one whatever was sent. That leaves nothing
 * else that was in the file, such as where the photo was taken.
 */
export async function remake(file: File) {
  if (file.size > biggest) return 'too large'
  try {
    const data = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize(3000, 3000, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer()
    const name = `customer-${randomBytes(8).toString('hex')}.jpg`
    return { data, name, mimetype: 'image/jpeg', size: data.length }
  } catch {
    return 'not a picture'
  }
}
