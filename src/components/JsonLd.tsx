import React from 'react'

/** Facts about a page that search engines can read, such as a price or a date. */
export const JsonLd = ({ data }: { data: object }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{
      __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(
        /</g,
        '\\u003c',
      ),
    }}
  />
)
