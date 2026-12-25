'use client'

import { useRouter } from 'next/navigation'
import React, { useState } from 'react'

const none = { address: '', password: '', server: '', user: '' }

export function MailboxForm({ connected }: { connected: boolean }) {
  const router = useRouter()
  const [typed, setTyped] = useState(none)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (path: string, done: string) => {
    setBusy(true)
    setMessage(path === 'connect' ? 'Trying it, which can take a little while…' : '')
    try {
      const response = await fetch(`/api/globals/form-settings/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(typed),
      })
      const answer = await response.json()
      setMessage(response.ok ? done : answer.error)
      if (response.ok) {
        setTyped(none)
        router.refresh()
      }
    } catch {
      setMessage('That did not work. Please try again.')
    }
    setBusy(false)
  }

  const other =
    typed.address.includes('@') && !/@(g|gm|gma|gmai|gmail.*|google.*)?$/i.test(typed.address)
  const input = (name: keyof typeof none, label: string, more: object = {}) => (
    <input
      // Not what the browser remembers for signing in here.
      autoComplete={name === 'password' ? 'new-password' : 'off'}
      aria-label={label}
      placeholder={label}
      value={typed[name]}
      onChange={(event) => setTyped({ ...typed, [name]: event.target.value })}
      // This screen is a form already, which Enter would save.
      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      {...more}
    />
  )
  return (
    <div className="order-link">
      {input('address', connected ? 'Another address, to change it' : 'Address to send from')}
      {input('password', 'Password of that account', { type: 'password' })}
      {other && (
        <>
          {input('server', 'Outgoing mail server')}
          {input('user', 'User name, if it is not the address')}
        </>
      )}
      <button
        type="button"
        className="btn btn--style-primary btn--size-small"
        disabled={
          busy || !typed.address.trim() || !typed.password || (other && !typed.server.trim())
        }
        onClick={() =>
          send('connect', `Connected. An email to check it was sent to ${typed.address.trim()}.`)
        }
      >
        Connect
      </button>
      {connected && (
        <button
          type="button"
          className="btn btn--style-secondary btn--size-small"
          disabled={busy}
          onClick={() =>
            window.confirm('The site will stop sending from this account. Disconnect?') &&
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
