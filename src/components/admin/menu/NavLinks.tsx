'use client'

import { NavGroup } from '@payloadcms/ui'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import React, { useState } from 'react'

type Item = {
  id: string
  name: string
  href: string
  /** The other screens it stands for. */
  also: string[]
  /** Where each type is found, with * for its number. */
  byType?: string
}
type Props = {
  groups: { group: string; open?: boolean; links: Item[] }[]
  types: { id: number; name: string }[]
}

function Entry({ item, types }: { item: Item; types: Props['types'] }) {
  const pathname = usePathname()
  const query = useSearchParams()
  const at = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const here = at(item.href) || item.also.some(at)
  const [chosen, setChosen] = useState<boolean>()
  const open = chosen ?? here
  const link = (
    <Link className="nav__link" id={item.id} href={item.href} prefetch={false}>
      {here && <div className="nav__link-indicator" />}
      <span className="nav__link-label">{item.name}</span>
    </Link>
  )
  if (!item.byType || !types.length) return link
  return (
    <>
      <div className="menu-parent">
        {link}
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${item.name} by type`}
          onClick={() => setChosen(!open)}
        >
          <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
      </div>
      {open && (
        <ul className="menu-types">
          {types.map(({ id, name }) => {
            const href = item.byType!.replace('*', String(id))
            const [path, search] = href.split('?')
            const shown =
              pathname === path.split('#')[0] &&
              (search
                ? [...new URLSearchParams(search)].every(([key, value]) => query.get(key) === value)
                : !item.also.includes(path))
            return (
              <li key={id}>
                <Link href={href} prefetch={false} aria-current={shown ? 'page' : undefined}>
                  {name}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

export function NavLinks({ groups, types }: Props) {
  return groups.map(({ group, open, links }) => (
    <NavGroup key={group} label={group} isOpen={open}>
      {links.map((item) => (
        <Entry key={item.id} item={item} types={types} />
      ))}
    </NavGroup>
  ))
}
