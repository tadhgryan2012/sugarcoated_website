import Link from 'next/link'
import React from 'react'

import { showDay } from '@/lib/orders'
import type { ClassDay } from '@/lib/places'
import { booking } from '@/lib/shop'

export const placesWords = ({ taken, places, product }: Omit<ClassDay, 'session' | 'date'>) =>
  typeof places === 'number'
    ? `${taken} of ${places} places taken`
    : taken || booking(product) !== 'none'
      ? `${taken} coming`
      : 'No booking'

/** The classes coming up, with how full they are. */
export function ClassLines({ classes }: { classes: ClassDay[] }) {
  if (!classes.length) return null
  return (
    <section className="order-group">
      <h3>
        Classes and events coming up <span>{classes.length}</span>
      </h3>
      <ul>
        {classes.map((item) => (
          <li key={item.session}>
            <Link
              className="order-line"
              href={`/admin/collections/products/${item.product.id}`}
              prefetch={false}
            >
              <span className="order-line-day">{showDay(item.date)}</span>
              <span className="order-line-what">
                <strong>{item.product.name}</strong>
              </span>
              <span className="order-line-how">{item.time}</span>
              <span className="order-money order-money--blue">{placesWords(item)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
