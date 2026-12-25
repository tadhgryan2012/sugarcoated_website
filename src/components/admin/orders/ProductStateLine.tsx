'use client'

import { useAllFormFields } from '@payloadcms/ui'
import Link from 'next/link'
import { reduceFieldsToValues } from 'payload/shared'
import React from 'react'

import { day, showDay, todayInIreland } from '@/lib/orders'
import { booking, inShop, missing, takesCard, unavailable } from '@/lib/shop'
import type { Rules } from '@/lib/productTypes'
import type { Work } from '@/lib/weeks'
import type { Product } from '@/payload-types'

import './orders.css'

/** Whether a product can be ordered as it is filled in now, and what it still needs. */
export function ProductStateLine({ cards, work }: { cards: boolean; work: Work }) {
  const [fields] = useAllFormFields()
  const product = reduceFieldsToValues(fields, true) as Product
  // The form says 0 for a list without anything in it.
  for (const name of ['sessions', 'days', 'choices', 'ways'] as const) {
    if (!Array.isArray(product[name])) product[name] = []
  }
  // Not kept until it is saved.
  const { rules, ordering } = product as Product & { rules?: Rules }
  if (rules?.gets) product.sells = ordering === 'ask' ? 'ask' : rules.gets
  const today = todayInIreland()
  const needs = missing(product, today)

  let words: string
  let connect = false
  let tone = 'amber'
  if (!product.type) words = 'First choose what type it is.'
  else if (product.hidden) words = 'Hidden. Nobody can see it in the shop.'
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
  } else if (unavailable(product, work, today) === 'stopped') {
    words = 'It is in the shop in grey. Nobody can order it until you change that below.'
  } else if (unavailable(product, work, today)) {
    words =
      'It is in the shop in grey, because no week has hours free to make it. It opens again by itself.'
  } else if (!cards && takesCard(product)) {
    words = 'It is in the shop, but customers cannot order it until you connect Stripe under '
    connect = true
  } else {
    words = 'It is in the shop and can be ordered.'
    tone = 'green'
    if (
      product.sells === 'item' &&
      product.when !== 'none' &&
      !product.hours &&
      product.taking !== 'always'
    ) {
      words += ' Type its hours of work, or any number can be ordered.'
    }
  }
  return (
    <p className={`product-state order-money order-money--${tone}`} role="status">
      {words}
      {connect && (
        <>
          <Link href="/admin/globals/card-payments">Card payments</Link>.
        </>
      )}
    </p>
  )
}
