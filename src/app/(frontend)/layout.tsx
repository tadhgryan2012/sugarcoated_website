import type { Metadata } from 'next'
import { getPayload } from 'payload'
import React from 'react'

import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { fonts } from '@/lib/fonts'
import { siteAddress } from '@/lib/stripe'
import config from '@/payload.config'
import './styles.css'

export const generateMetadata = (): Metadata => ({
  // Pictures shown when a page is shared need the whole address of the site.
  metadataBase: new URL(siteAddress()),
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32' },
      { url: '/favicon-192x192.png', sizes: '192x192' },
    ],
    apple: '/apple-touch-icon.png',
  },
  title: 'Bespoke handcrafted cakes for your special occasions',
  description:
    'I create bespoke handcrafted cakes for your special occasions, taking great pride in providing cakes and treats that taste sensational and are visually stunning. All cakes are baked from scratch the old fashioned way with top quality locally sourced ingredients where possible, real butter, free-range eggs, Belgium chocolate, jams and curds.',
})

// Header and footer are edited in the admin panel, so read them on every request.
export const dynamic = 'force-dynamic'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const payload = await getPayload({ config })
  const [header, footer] = await Promise.all([
    payload.findGlobal({ slug: 'header' }),
    payload.findGlobal({ slug: 'footer' }),
  ])

  return (
    <html lang="en" className={fonts}>
      <body>
        <Header data={header} />
        {children}
        <Footer data={footer} header={header} />
      </body>
    </html>
  )
}
