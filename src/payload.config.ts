import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import { Users } from './collections/Users'
import { Forms } from './collections/Forms'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { Products } from './collections/Products'
import { Orders } from './collections/Orders'
import { Header } from './globals/Header'
import { Footer } from './globals/Footer'
import { HomePage } from './globals/HomePage'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: dirname },
    // The page itself, shown beside the form that edits it.
    livePreview: {
      collections: ['pages', 'posts', 'products'],
      globals: ['home-page', 'header', 'footer'],
      url: ({ data, collectionConfig, globalConfig }) => {
        if (globalConfig) return '/preview/home'
        return data?.id ? `/preview/${collectionConfig!.slug}/${data.id}` : null
      },
      breakpoints: [
        { label: 'Phone', name: 'phone', width: 390, height: 844 },
        { label: 'Computer', name: 'computer', width: 1280, height: 800 },
      ],
    },
  },
  collections: [Pages, Posts, Products, Forms, Orders, Media, Users],
  globals: [Header, Footer, HomePage],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || process.env.DATABASE_URI },
  }),
  sharp,
})
