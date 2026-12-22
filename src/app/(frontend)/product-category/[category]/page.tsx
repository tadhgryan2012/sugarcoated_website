import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import React from 'react'

import { ShopList } from '@/components/ShopList'
import { inSection, isShopSection, shopSections } from '@/lib/shop'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ category: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params
  return { title: isShopSection(category) ? shopSections[category] : 'Page not found' }
}

export default async function ShopSectionPage({ params }: Props) {
  const { category } = await params
  if (!isShopSection(category)) notFound()

  return <ShopList title={shopSections[category]} where={inSection(category)} />
}
