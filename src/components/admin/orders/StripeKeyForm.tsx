'use client'

import { useRouter } from 'next/navigation'
import React, { useState } from 'react'

export function StripeKeyForm({ connected }: { connected: boolean }) {
  const router = useRouter()
  const [key, setKey] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (path: string, done: string) => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/globals/card-payments/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      })
      const answer = await response.json()
      setMessage(response.ok ? done : answer.error)
      if (response.ok) {
        setKey('')
        router.refresh()
      }
    } catch {
      setMessage('That did not work. Please try again.')
    }
    setBusy(false)
  }

  // Not a form of its own: this screen already is one.
  return (
    <div className="order-link">
      <input
        type="password"
        autoComplete="off"
        aria-label="Stripe secret key"
        placeholder={connected ? 'Paste another key to change it' : 'sk_live_…'}
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <button
        type="button"
        className="btn btn--style-primary btn--size-small"
        disabled={busy || !key.trim()}
        onClick={() => send('connect', 'Connected.')}
      >
        Connect
      </button>
      {connected && (
        <button
          type="button"
          className="btn btn--style-secondary btn--size-small"
          disabled={busy}
          onClick={() =>
            window.confirm('Customers will not be able to pay by card. Disconnect?') &&
            send('disconnect', 'Disconnected.')
          }
        >
          Disconnect
        </button>
      )}
      <p role="status">{message}</p>
    </div>
  )
}
