import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { contactOf } from '@/lib/enquiry'
import { idOf } from '@/lib/tags'

import { MakeOrder } from './MakeOrder'

import './orders.css'

/** What someone sent, to read, and a button that makes an order of it. */
export async function Enquiry({ payload, id }: UIFieldServerProps) {
  if (!id) return null
  const entry = await payload.findByID({ collection: 'form-entries', id, depth: 1 })
  const { email, phone } = contactOf(entry.answers ?? [])
  const photos = (entry.pictures ?? []).filter((photo) => typeof photo === 'object')
  return (
    <div className="enquiry">
      <div className="order-buttons">
        <MakeOrder id={entry.id} order={entry.order ? idOf(entry.order) : null} />
        {email && (
          <a className="btn btn--style-secondary btn--size-small" href={`mailto:${email}`}>
            Email them
          </a>
        )}
        {phone && (
          <a
            className="btn btn--style-secondary btn--size-small"
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
          >
            Phone them
          </a>
        )}
      </div>
      <dl>
        {entry.answers?.map(({ id, question, answer }) => (
          <div key={id}>
            <dt>{question}</dt>
            <dd>{answer || '-'}</dd>
          </div>
        ))}
      </dl>
      {photos.length > 0 && (
        <ul className="enquiry-photos">
          {photos.map(({ id, url, filename }) => (
            <li key={id}>
              <a href={url!} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url!} alt={`Photo they sent, ${filename}`} loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
