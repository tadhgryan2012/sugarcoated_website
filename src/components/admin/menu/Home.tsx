import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

import { Today } from '../orders/Today'
import { menu } from './screens'

import './menu.css'

/** The first screen: what needs doing, then what each part of the admin is for. */
export function Home({ payload }: { payload: Payload }) {
  const kind = (slug: string) =>
    payload.config.globals.some((global) => global.slug === slug) ? 'globals' : 'collections'
  return (
    <Gutter>
      <Today payload={payload} />
      {menu.map(({ group, screens }) => (
        <section key={group} className="menu-cards">
          <h2>{group}</h2>
          <ul>
            {screens.map(({ slug, name, about }) => (
              <li key={slug}>
                <Link href={`/admin/${kind(slug)}/${slug}`} prefetch={false}>
                  <strong>{name}</strong>
                  <span>{about}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Gutter>
  )
}
