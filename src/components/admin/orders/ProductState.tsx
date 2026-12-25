import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { stripeFor } from '@/lib/stripe'

import { ProductStateLine } from './ProductStateLine'

export async function ProductState({ payload }: UIFieldServerProps) {
  return <ProductStateLine cards={Boolean(await stripeFor(payload))} />
}
