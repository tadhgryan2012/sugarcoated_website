'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

import '../orders/orders.css'

type Person = { id: number; name: string; email?: string; newsletter: boolean; tagged: boolean }

/** On a tag: everyone, to tick who belongs to it. Each tick is kept at once. */
export function People() {
  const { id } = useDocumentInfo()
  const [people, setPeople] = useState<Person[]>()
  const [find, setFind] = useState('')
  const [message, setMessage] = useState('')
  const url = `/api/tags/${id}/people`

  useEffect(() => {
    if (!id) return
    fetch(url)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setPeople)
      .catch(() => setMessage('The customers could not be loaded. Reload the page to try again.'))
  }, [id, url])

  if (!id) return <p className="order-box">Save the tag first. Then you can choose who has it.</p>
  if (!people) return <p className="order-box">{message || 'Loading the customers…'}</p>

  const mark = (customer: number, on: boolean) =>
    setPeople((all) => all?.map((each) => (each.id === customer ? { ...each, tagged: on } : each)))
  const tick = async ({ id: customer, name }: Person, on: boolean) => {
    mark(customer, on)
    setMessage('')
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ customer, on }),
    }).catch(() => null)
    if (response?.ok) return setMessage(on ? `${name} has this tag.` : `${name} no longer has it.`)
    mark(customer, !on)
    setMessage(`${name} could not be changed. Please try again.`)
  }

  const wanted = find.trim().toLowerCase()
  const shown = people.filter(({ name, email }) =>
    `${name} ${email ?? ''}`.toLowerCase().includes(wanted),
  )
  const tagged = people.filter((person) => person.tagged)
  return (
    <section className="order-box" aria-label="Who has this tag">
      <p>
        {tagged.length} {tagged.length === 1 ? 'customer has' : 'customers have'} this tag, and{' '}
        {tagged.filter(({ newsletter }) => newsletter).length} of them get the newsletter. Ticks are
        saved by themselves.
      </p>
      <input
        type="search"
        className="tag-find"
        aria-label="Find a customer"
        placeholder="Find by name or email"
        value={find}
        onChange={(event) => setFind(event.target.value)}
      />
      <ul className="tag-people">
        {shown.map((person) => (
          <li key={person.id}>
            <label>
              <input
                type="checkbox"
                checked={person.tagged}
                onChange={(event) => void tick(person, event.target.checked)}
              />
              <strong>{person.name}</strong>
              {person.email && person.email !== person.name && <span>{person.email}</span>}
              {!person.newsletter && <em>Does not get the newsletter</em>}
            </label>
          </li>
        ))}
      </ul>
      {!shown.length && <p>{people.length ? 'Nobody is called that.' : 'No customers yet.'}</p>}
      <p role="status">{message}</p>
    </section>
  )
}
