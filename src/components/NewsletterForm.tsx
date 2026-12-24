'use client'

import React, { useState } from 'react'

import { useReady } from './useReady'

export function NewsletterForm() {
  const ready = useReady()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function signUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      form.reset()
      setMessage('Thank you, you are signed up.')
    } catch (error) {
      setMessage((error as Error).message || 'Something went wrong. Please try again.')
    }
    setBusy(false)
  }

  return (
    <form className="newsletter" onSubmit={signUp}>
      <label htmlFor="newsletter-email">Subscribe to my newsletter</label>
      <input
        id="newsletter-email"
        name="email"
        type="email"
        placeholder="Email"
        autoComplete="email"
        required
      />
      {/* Only programs that fill in everything find this. */}
      <input className="not-for-people" name="website" tabIndex={-1} autoComplete="off" />
      <button type="submit" disabled={!ready || busy}>
        Subscribe
      </button>
      <small>We can see whether you open them. You can stop at any time.</small>
      <p role="status">{message}</p>
    </form>
  )
}
