import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { contactOf } from '@/lib/enquiry'

import { MakeOrder } from './MakeOrder'

import './orders.css'

/** What someone sent, to read, and a button that makes an order of it. */
export async function Enquiry({ payload, id }: UIFieldServerProps) {
  if (!id) return null
  const entry = await payload.findByID({ collection: 'form-entries', id, depth: 0 })
  const { email, phone } = contactOf(entry.answers ?? [])
  return (
    <div className="enquiry">
      <div className="order-buttons">
        <MakeOrder id={entry.id} order={(entry.order as number | null) ?? null} />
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
    </div>
  )
}
