import path from 'path'
import type { Payload } from 'payload'
import { fileURLToPath } from 'url'

export type SeedImage = { file: string; alt: string }

export const imageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'images')

/** The id of the uploaded picture. Each file is uploaded once, however often it is used. */
export async function upload(payload: Payload, { file, alt }: SeedImage) {
  // Matched on the key, because Payload renames a file when the name is already taken.
  const { docs } = await payload.find({
    collection: 'media',
    where: { seedKey: { equals: file } },
    limit: 1,
  })
  if (docs[0]) return docs[0].id
  const media = await payload.create({
    collection: 'media',
    data: { alt, seedKey: file },
    filePath: path.join(imageDir, file),
  })
  return media.id
}
