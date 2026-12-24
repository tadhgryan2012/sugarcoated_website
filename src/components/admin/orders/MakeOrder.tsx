'use client'

import React, { useState } from 'react'

export function MakeOrder({ id, order }: { id: number; order: number | null }) {
  const [state, setState] = useState<'busy' | 'failed'>()
  const button = 'btn btn--style-primary btn--size-small'
  if (order) {
    return (
      <a className={button} href={`/admin/collections/orders/${order}`}>
        Open the order
      </a>
    )
  }
  const make = async () => {
    setState('busy')
    try {
      const response = await fetch(`/api/form-entries/${id}/order`, { method: 'POST' })
      if (!response.ok) throw new Error()
      window.location.href = `/admin/collections/orders/${(await response.json()).id}`
    } catch {
      setState('failed')
    }
  }
  return (
    <>
      <button type="button" className={button} onClick={make} disabled={state === 'busy'}>
        Make an order
      </button>
      {state === 'failed' && <p role="alert">That did not work. Please try again.</p>}
    </>
  )
}
