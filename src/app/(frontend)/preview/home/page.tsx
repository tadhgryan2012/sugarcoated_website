import type { Metadata } from 'next'
import React from 'react'

import { RefreshOnSave } from '@/components/RefreshOnSave'
import { staffOnly } from '@/lib/staff'
import HomePage from '../../page'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Preview', robots: { index: false } }

/** The home page, which also shows the header and footer being edited. */
export default async function Preview() {
  await staffOnly()

  return (
    <>
      <RefreshOnSave />
      <HomePage />
    </>
  )
}
