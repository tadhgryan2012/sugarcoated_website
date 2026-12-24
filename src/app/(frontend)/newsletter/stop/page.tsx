import type { Metadata } from 'next'
import React from 'react'

import { readSigned } from '@/lib/signed'

export const metadata: Metadata = { title: 'Newsletter', robots: { index: false } }

type Props = { searchParams: Promise<Record<string, string>> }

/** Where the link under a newsletter goes. It asks first, as programs open links too. */
export default async function StopPage({ searchParams }: Props) {
  const asked = await searchParams
  const query = `?${new URLSearchParams(asked)}`
  const words = asked.done
    ? 'You will not get the newsletter any more.'
    : readSigned(query)
      ? 'Do you want to stop getting the newsletter?'
      : 'This link does not work. Please use the one at the bottom of the newsletter.'
  return (
    <main>
      <div className="not-found">
        <h1>Newsletter</h1>
        <p role="status">{words}</p>
        {!asked.done && readSigned(query) && (
          <form method="post" action={`/api/newsletter/stop${query}`}>
            <button type="submit" className="shop-button">
              Yes, stop it
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
