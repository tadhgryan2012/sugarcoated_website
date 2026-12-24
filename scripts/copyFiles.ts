/**
 * Copies the files of the site to the storage server in .env, or with "back" from it to the
 * folders beside the site. What is already there is left alone, and nothing is deleted.
 */
import 'dotenv/config'

import { GetObjectCommand, paginateListObjectsV2, PutObjectCommand } from '@aws-sdk/client-s3'
import fs from 'fs/promises'
import path from 'path'

import { buckets, folders, kinds, makeBucket, storage, stored } from '../src/lib/storage'

if (!stored) {
  console.error('There is no S3_BUCKET in .env, so there is no storage server to copy to or from.')
  process.exit(1)
}
const types: Record<string, string> = {
  ...{ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' },
  ...{ '.gif': 'image/gif', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' },
  ...{ '.mp4': 'video/mp4', '.webm': 'video/webm' },
}
const back = process.argv.includes('back')

for (const kind of kinds) {
  const [Bucket, folder] = [buckets[kind], folders[kind]]
  await makeBucket(Bucket)
  await fs.mkdir(folder, { recursive: true })
  const there = new Set<string>()
  for await (const page of paginateListObjectsV2({ client: storage() }, { Bucket })) {
    for (const { Key } of page.Contents ?? []) there.add(Key!)
  }
  const files = await fs.readdir(folder, { withFileTypes: true })
  const here = new Set(files.filter((file) => file.isFile()).map(({ name }) => name))
  const [from, to] = back ? [there, here] : [here, there]
  const todo = [...from].filter((name) => !to.has(name) && !name.startsWith('.'))
  // A few at a time.
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let name = todo.pop(); name; name = todo.pop()) {
        const file = path.join(folder, path.basename(name))
        if (back) {
          const { Body } = await storage().send(new GetObjectCommand({ Bucket, Key: name }))
          await fs.writeFile(file, await Body!.transformToByteArray())
        } else {
          const ContentType = types[path.extname(name).toLowerCase()] ?? 'application/octet-stream'
          const Body = await fs.readFile(file)
          await storage().send(new PutObjectCommand({ Bucket, Key: name, Body, ContentType }))
        }
        to.add(name)
      }
    }),
  )
  console.log(`${kind}: ${from.size} files, all ${back ? 'beside the site' : `in ${Bucket}`}`)
}
