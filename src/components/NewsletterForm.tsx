'use client'

import React, { useState } from 'react'

export function NewsletterForm() {
  const [submitted, setSubmitted] = useState(false)

  return (
    <form
      className="newsletter"
      onSubmit={(e) => {
        e.preventDefault()
        setSubmitted(true)
      }}
    >
      <label htmlFor="newsletter-email">Subscribe to my newsletter</label>
      <input id="newsletter-email" type="email" placeholder="Email" aria-label="Email" required />
      <button type="submit">Subscribe</button>
      <p role="status">{submitted && 'Sorry, signup is not available yet.'}</p>
    </form>
  )
}
