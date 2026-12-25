import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { stripeFor } from '@/lib/stripe'
import { workFor } from '@/lib/work'

import { ProductStateLine } from './ProductStateLine'

export async function ProductState({ payload }: UIFieldServerProps) {
  const [stripe, work] = await Promise.all([stripeFor(payload), workFor(payload)])
  return <ProductStateLine cards={Boolean(stripe)} work={work} />
}
