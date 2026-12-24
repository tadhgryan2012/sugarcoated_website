'use client'

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react'
import { useRouter } from 'next/navigation'
import React from 'react'

/** Inside the admin's preview, loads the page again each time the editor saves. */
export function RefreshOnSave() {
  const router = useRouter()

  return (
    <RefreshRouteOnSave
      refresh={() => router.refresh()}
      // The admin and the preview are the same site, whatever address it was opened at.
      serverURL={typeof window === 'undefined' ? '' : window.location.origin}
    />
  )
}
