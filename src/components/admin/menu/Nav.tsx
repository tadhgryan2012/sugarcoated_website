import { NavHamburger, NavWrapper } from '@payloadcms/next/client'
import { Logout } from '@payloadcms/ui'
import type { Payload, PayloadRequest } from 'payload'
import React from 'react'

import { menu } from './screens'
import { NavLinks } from './NavLinks'

import './menu.css'

type Props = { payload: Payload; req?: PayloadRequest; user?: { id: number } | null }

/** The menu on the left. Orders, products and emails open into the types of product there are. */
export async function Nav({ payload, req, user: given }: Props) {
  const user = given ?? req?.user
  if (!user) return null
  const [types, kept] = await Promise.all([
    payload.find({
      collection: 'product-types',
      where: { retired: { not_equals: true } },
      sort: ['position', 'id'],
      pagination: false,
      depth: 0,
    }),
    payload.find({
      collection: 'payload-preferences',
      where: { key: { equals: 'nav' }, 'user.value': { equals: user.id } },
      limit: 1,
      depth: 0,
    }),
  ])
  const open = (kept.docs[0]?.value as { groups?: Record<string, { open?: boolean }> } | undefined)
    ?.groups
  const isGlobal = (slug: string) => payload.config.globals.some((global) => global.slug === slug)
  return (
    <NavWrapper baseClass="nav">
      <nav className="nav__wrap">
        <NavLinks
          groups={menu.map(({ group, screens }) => ({
            group,
            open: open?.[group]?.open,
            links: screens.map(({ slug, name, short, types: byType, tabs }) => ({
              id: isGlobal(slug) ? `nav-global-${slug}` : `nav-${slug}`,
              name: short ?? name,
              href: `/admin/${isGlobal(slug) ? 'globals' : 'collections'}/${slug}`,
              also: (tabs ?? []).map(
                (tab) => `/admin/${isGlobal(tab.slug) ? 'globals' : 'collections'}/${tab.slug}`,
              ),
              byType,
            })),
          }))}
          types={types.docs.map(({ id, name }) => ({ id, name }))}
        />
        <div className="nav__controls">
          <Logout />
        </div>
      </nav>
      <div className="nav__header">
        <div className="nav__header-content">
          <NavHamburger baseClass="nav" />
        </div>
      </div>
    </NavWrapper>
  )
}
