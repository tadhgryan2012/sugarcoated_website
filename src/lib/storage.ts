import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  type S3ClientConfig,
  S3Client,
} from '@aws-sdk/client-s3'
import { s3Storage } from '@payloadcms/storage-s3'
import fs from 'fs/promises'
import path from 'path'
import type { Plugin } from 'payload'

const { S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY } = process.env

/** The folders that files are in when they are kept beside the site. */
export const folders = {
  media: path.resolve(process.cwd(), 'media'),
  'private-files': path.resolve(process.cwd(), 'private-files'),
}
export type Kind = keyof typeof folders
export const kinds = Object.keys(folders) as Kind[]

/** Files are kept on a storage server once one is named in the settings. */
export const stored = Boolean(S3_BUCKET)

/** Two of them, so that opening up the pictures can never open up what is sold. */
export const buckets: Record<Kind, string> = {
  media: S3_BUCKET ?? '',
  'private-files': `${S3_BUCKET}-private`,
}

const settings: S3ClientConfig = {
  region: S3_REGION || 'auto',
  ...(S3_ENDPOINT && { endpoint: S3_ENDPOINT, forcePathStyle: true }),
  credentials: { accessKeyId: S3_ACCESS_KEY ?? '', secretAccessKey: S3_SECRET_KEY ?? '' },
}

let client: S3Client | undefined
export const storage = () => (client ??= new S3Client(settings))

/**
 * Visitors still ask the site for a file, which checks whether they may have it. The columns this
 * needs are there either way, so that turning it on or off never changes the database.
 */
export const storagePlugins: Plugin[] = kinds.map((kind) =>
  s3Storage({
    enabled: stored,
    alwaysInsertFields: true,
    bucket: buckets[kind],
    collections: { [kind]: true },
    config: settings,
  }),
)

export async function readStored(kind: Kind, filename: string) {
  const name = path.basename(filename)
  if (!stored) return new Uint8Array(await fs.readFile(path.join(folders[kind], name)))
  const found = await storage().send(new GetObjectCommand({ Bucket: buckets[kind], Key: name }))
  return new Uint8Array(await found.Body!.transformToByteArray())
}

/** A file that is sold, for someone who has bought it. */
export const readPrivateFile = (filename: string) => readStored('private-files', filename)

export async function makeBucket(Bucket: string) {
  try {
    await storage().send(new HeadBucketCommand({ Bucket }))
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) {
      throw error
    }
    await storage().send(new CreateBucketCommand({ Bucket }))
  }
}
