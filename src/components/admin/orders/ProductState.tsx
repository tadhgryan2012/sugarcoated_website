'use client'

import { useAllFormFields } from '@payloadcms/ui'
import { reduceFieldsToValues } from 'payload/shared'
import React from 'react'

import { day, showDay, todayInIreland } from '@/lib/orders'
import { booking, inShop, missing } from '@/lib/shop'
import type { Product } from '@/payload-types'

import './orders.css'

/** Whether a product can be ordered as it is filled in now, and what it still needs. */
export function ProductState() {
  const [fields] = useAllFormFields()
  const product = reduceFieldsToValues(fields, true) as Product
  const today = todayInIreland()
  const needs = missing(product, today)

  let words: string
  let tone = 'amber'
  if (product.hidden) words = 'Hidden. Nobody can see it in the shop.'
  else if (!inShop(product, today)) {
    const from = day(product.showFrom)
    words =
      from && from > today
        ? `It will be in the shop from ${showDay(from)}.`
        : 'Its last day in the shop has passed.'
  } else if (needs) words = `It is in the shop, but cannot be ordered yet. ${needs}`
  else if (product.sells === 'ask') {
    words = 'It is in the shop, with a button to ask about it.'
    tone = 'green'
  } else if (booking(product) === 'none') {
    words = 'It shows between your events. Nobody has to book it, so it is not in the shop.'
    tone = 'green'
  } else if (product.sells !== 'class' && product.sells !== 'download' && product.stock === 0) {
    words = 'It is in the shop as sold out.'
  } else {
    words = 'It is in the shop and can be ordered.'
    tone = 'green'
  }
  return (
    <p className={`product-state order-money order-money--${tone}`} role="status">
      {words}
    </p>
  )
}
