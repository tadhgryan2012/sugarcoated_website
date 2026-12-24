import type { MetadataRoute } from 'next'

import { siteAddress } from '@/lib/stripe'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // Pictures are served from under /api, and are welcome in search results.
      allow: ['/', '/api/media/file/'],
      disallow: ['/admin', '/api/', '/preview/', '/visual-editor'],
    },
    sitemap: `${siteAddress()}/sitemap.xml`,
  }
}
