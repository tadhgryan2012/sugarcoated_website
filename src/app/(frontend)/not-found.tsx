import Link from 'next/link'
import React from 'react'

export default function NotFound() {
  return (
    <main className="not-found">
      <h1>Page not found</h1>
      <p>Sorry, there is nothing at this address.</p>
      <Link className="button" href="/">
        Go to the home page
      </Link>
    </main>
  )
}
