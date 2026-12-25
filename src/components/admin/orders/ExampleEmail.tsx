'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import React, { useState } from 'react'

/** Sends the admin one of the emails as it was last saved. */
export function ExampleEmail({ kind }: { kind: string }) {
  const [message, setMessage] = useState('')
  // On a type of product, or the one for all of them.
  const { id } = useDocumentInfo()
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    setMessage('')
    try {
      const from = id ? `/api/product-types/${id}` : '/api/globals/customer-emails'
      const response = await fetch(`${from}/example/${kind}`, {
        method: 'POST',
      })
      setMessage((await response.json()).message)
    } catch {
      setMessage('That did not work. Please try again.')
    }
    setBusy(false)
  }
  return (
    <div className="order-buttons">
      <button
        type="button"
        className="btn btn--size-small btn--style-secondary"
        onClick={send}
        disabled={busy}
      >
        Send me an example
      </button>
      <span role="status">{message || 'Save first: it sends what was saved.'}</span>
    </div>
  )
}
