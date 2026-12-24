import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import { Users } from './collections/Users'
import { Customers } from './collections/Customers'
import { FormEntries } from './collections/FormEntries'
import { Forms } from './collections/Forms'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { Products } from './collections/Products'
import { Orders } from './collections/Orders'
import { ShopSections } from './collections/ShopSections'
import { BasketItems } from './collections/BasketItems'
import { Discounts } from './collections/Discounts'
import { GiftCards } from './collections/GiftCards'
import { Checkouts } from './collections/Checkouts'
import { PrivateFiles } from './collections/PrivateFiles'
import { Tags } from './collections/Tags'
import { Newsletters, NewsletterSends } from './collections/Newsletters'
import { SentEmails } from './collections/SentEmails'
import { Payments } from './collections/Payments'
import { storagePlugins } from './lib/storage'
import { collectionInMenu, globalInMenu } from './components/admin/menu/screens'
import { globals } from './globals'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: dirname },
    components: {
      views: { dashboard: { Component: '/components/admin/menu/Home#Home' } },
    },
    // The page itself, shown beside the form that edits it.
    livePreview: {
      collections: ['posts', 'products'],
      globals: ['header', 'footer'],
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
  collections: [
    Orders,
    FormEntries,
    Customers,
    Tags,
    Products,
    ShopSections,
    PrivateFiles,
    SentEmails,
    Payments,
    Checkouts,
    BasketItems,
    GiftCards,
    Discounts,
    Pages,
    Posts,
    Newsletters,
    NewsletterSends,
    Forms,
    Media,
    Users,
  ].map(collectionInMenu),
  globals: globals.map(globalInMenu),
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || process.env.DATABASE_URI },
  }),
  sharp,
  plugins: storagePlugins,
  // Without an email account set in .env, nothing is sent and entries are only kept.
  ...(process.env.SMTP_HOST && {
    email: nodemailerAdapter({
      defaultFromAddress: process.env.EMAIL_FROM || process.env.SMTP_USER || '',
      defaultFromName: 'Sugarcoated by Lisa website',
      transportOptions: {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      },
    }),
  }),
})
