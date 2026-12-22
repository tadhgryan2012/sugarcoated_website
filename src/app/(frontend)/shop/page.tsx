import type { Metadata } from 'next'
import React from 'react'

import { ShopList } from '@/components/ShopList'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Shop' }

export default function Shop() {
  return <ShopList title="Sugarcoated By Lisa Delicious Items" />
}
