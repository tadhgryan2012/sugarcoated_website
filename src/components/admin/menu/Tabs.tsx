'use client'

import { useConfig, useListDrawerContext } from '@payloadcms/ui'
import Link from 'next/link'
import React from 'react'

import { tabsFor } from './screens'

import './menu.css'

/** Moves between screens that belong together and share one place in the menu. */
export function Tabs({ current }: { current: string }) {
  const { config } = useConfig()
  // In a list that is open to pick from, they would lead away from what is being changed.
  const { isInDrawer } = useListDrawerContext()
  if (isInDrawer) return null
  return (
    <nav className="menu-tabs" aria-label="Related screens">
      {tabsFor(current)?.map(({ slug, label }) => {
        const kind = config.globals.some((global) => global.slug === slug)
          ? 'globals'
          : 'collections'
        return (
          <Link
            key={slug}
            href={`/admin/${kind}/${slug}`}
            prefetch={false}
            aria-current={slug === current ? 'page' : undefined}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
