'use client'

import { useDocumentInfo, useFormModified } from '@payloadcms/ui'
import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'

import '../orders/orders.css'

type Status = {
  state: 'draft' | 'sending' | 'sent'
  sentAt?: string | null
  problem?: string | null
  people: number
  sent: number
  failed: number
  perHour: number
  blocked?: string | null
}

const persons = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`

/** On a newsletter: how it looks, a test to yourself, and sending it to everyone. */
export function Send() {
  const { id } = useDocumentInfo()
  const modified = useFormModified()
  const [status, setStatus] = useState<Status>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const url = `/api/newsletters/${id}`

  const load = useCallback(
    () =>
      fetch(`${url}/status`)
        .then((response) => {
          if (!response.ok) throw new Error()
          return response.json()
        })
        .then(setStatus)
        .catch(() => setMessage('It could not be loaded. Reload the page to try again.')),
    [url],
  )
  useEffect(() => {
    if (id) void load()
  }, [id, load])
  const sending = status?.state === 'sending'
  useEffect(() => {
    if (!sending) return
    const again = setInterval(() => void load(), 5000)
    return () => clearInterval(again)
  }, [sending, load])

  if (!id) return <p className="order-box">Type the subject and save. Then you can write it.</p>
  if (!status) return <p className="order-box">{message || 'Loading…'}</p>

  const post = async (what: 'test' | 'send' | 'again') => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${url}/${what}`, { method: 'POST' })
      const answer = await response.json()
      if (!response.ok) throw new Error(answer.errors?.[0]?.message ?? answer.error)
      // Loaded anew, because it can no longer be changed.
      if (what === 'send') return window.location.reload()
      setMessage(answer.message ?? '')
      await load()
    } catch (error) {
      setMessage((error as Error).message || 'That did not work. Please try again.')
    }
    setBusy(false)
  }
  const send = () => {
    const sure = `Send this to ${persons(status.people)} now? It cannot be taken back.`
    if (window.confirm(sure)) void post('send')
  }

  const small = 'btn btn--size-small btn--style-'
  const { state, people, sent, failed, perHour, blocked, problem } = status
  const everyone = (
    <Link
      href="/admin/collections/customers?where[or][0][and][0][newsletter][equals]=true"
      prefetch={false}
    >
      {persons(people)}
    </Link>
  )
  return (
    <section className="order-box" aria-label="Sending">
      {state === 'draft' ? (
        <>
          <p>
            {people ? <>{everyone} signed up for it.</> : 'Nobody has signed up for it yet.'}
            {people > perHour &&
              ` It goes to ${perHour} an hour, so it takes about ${Math.ceil(people / perHour)} hours.`}
          </p>
          <div className="order-buttons">
            <a className={`${small}primary`} href={`/visual-editor/newsletters/${id}`}>
              Write it
            </a>
            <button
              type="button"
              className={`${small}secondary`}
              disabled={busy || modified}
              onClick={() => void post('test')}
            >
              Send me a test
            </button>
            <button
              type="button"
              className={`${small}secondary`}
              disabled={busy || modified || !people || Boolean(blocked)}
              onClick={send}
            >
              Send to {persons(people)}
            </button>
          </div>
          {modified ? <p>Save the subject first.</p> : blocked && <p>{blocked}</p>}
        </>
      ) : (
        <>
          <p>
            {state === 'sending' ? 'It is being sent. ' : 'Sent. '}
            {persons(sent)} got it
            {status.sentAt && `, from ${new Date(status.sentAt).toLocaleDateString('en-IE')}`}.
            {state === 'sending' &&
              ` It goes to at most ${perHour} an hour, by itself. You can close this.`}
          </p>
          {problem && <p>{problem}</p>}
          {failed > 0 && (
            <p>
              {persons(failed)} could not be reached: their address was refused.{' '}
              <button
                type="button"
                className={`${small}secondary`}
                disabled={busy}
                onClick={() => void post('again')}
              >
                Try them again
              </button>
            </p>
          )}
        </>
      )}
      <p role="status">{message}</p>
      {/* Nothing in it can run or be followed: it is only to look at. */}
      <iframe
        className="newsletter-look"
        title="How it looks"
        src={`${url}/email`}
        sandbox=""
        loading="lazy"
      />
    </section>
  )
}
