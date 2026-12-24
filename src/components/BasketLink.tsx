'use client'

import Link from 'next/link'
import React, { useEffect, useState } from 'react'

import { BasketIcon } from './Icons'

/** The way to the basket, once there is something in it. */
export function BasketLink() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!/(^|; )has-basket=1/.test(document.cookie)) return
    fetch('/api/basket')
      .then((response) => response.json())
      .then((answer) => setCount(answer.count ?? 0))
      .catch(() => {})
    const changed = (event: Event) => setCount((event as CustomEvent<number>).detail)
    window.addEventListener('basket', changed)
    return () => window.removeEventListener('basket', changed)
  }, [])
  if (!count) return null
  return (
    <li className="basket-link">
      <Link href="/basket" aria-label={`Basket, ${count} ${count === 1 ? 'thing' : 'things'}`}>
        <BasketIcon />
        <span aria-hidden="true">{count}</span>
      </Link>
    </li>
  )
}
