'use client'

import { usePathname } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'

import type { Header as HeaderData } from '@/payload-types'

import { BasketLink } from './BasketLink'
import {
  CakeIcon,
  CaretIcon,
  CloseIcon,
  FacebookIcon,
  InstagramIcon,
  MenuIcon,
  PhoneIcon,
  UserIcon,
} from './Icons'

type Item = NonNullable<HeaderData['menu']>[number]

const socials = [
  { key: 'facebook', label: 'Facebook', Icon: FacebookIcon },
  { key: 'instagram', label: 'Instagram', Icon: InstagramIcon },
  { key: 'login', label: 'Log in', Icon: UserIcon },
  { key: 'school', label: 'Cake school', Icon: CakeIcon },
] as const

const trimSlash = (path: string) => path.replace(/(?!^)\/$/, '')

export function Header({ data }: { data: HeaderData }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [openItem, setOpenItem] = useState<string | null>(null)
  const pointer = useRef('')
  const menu = data.menu ?? []
  const links = socials.filter(({ key }) => data.social?.[key])

  // Touch browsers do not always move focus, so also close on a press outside.
  useEffect(() => {
    if (!openItem) return
    const close = (event: PointerEvent) => {
      const inside = (event.target as Element).closest(`[data-item="${openItem}"]`)
      if (!inside) setOpenItem(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [openItem])

  const link = ({ label, href }: { label: string; href: string }) => (
    <a
      className="menu-link"
      href={href}
      aria-current={trimSlash(href) === trimSlash(pathname) ? 'page' : undefined}
    >
      {label}
    </a>
  )

  const item = (entry: Item, key: string) => {
    if (!entry.children?.length) return <li key={key}>{link(entry)}</li>

    const open = openItem === key
    const linked = entry.href !== '#'
    const toggle = (
      <button
        type="button"
        className={linked ? 'caret-toggle' : 'menu-link label-toggle'}
        aria-expanded={open}
        aria-label={linked ? `${entry.label} submenu` : undefined}
        onPointerDown={(e) => (pointer.current = e.pointerType)}
        onClick={(e) => {
          // A mouse has already opened it by hovering, so a click must not shut it.
          const mouse = e.detail > 0 && pointer.current === 'mouse'
          setOpenItem(open && !mouse ? null : key)
        }}
      >
        {!linked && entry.label}
        <CaretIcon />
      </button>
    )

    return (
      <li
        key={key}
        data-item={key}
        className="has-children"
        onPointerEnter={(e) => e.pointerType === 'mouse' && setOpenItem(key)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setOpenItem(null)}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpenItem(null)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.currentTarget.querySelector('button')?.focus()
          setOpenItem(null)
        }}
      >
        <span className="menu-parent">
          {linked && link(entry)}
          {toggle}
        </span>
        <ul className="submenu" data-open={open}>
          {entry.children.map((child, i) => (
            <li key={child.id ?? i}>{link(child)}</li>
          ))}
        </ul>
      </li>
    )
  }

  const list = (side: Item['side']) => (
    <ul className={`menu menu-${side}`}>
      {menu.filter((m) => m.side === side).map((m, i) => item(m, `${side}-${i}`))}
    </ul>
  )

  return (
    <header className="site-header">
      {(data.phone || links.length > 0) && (
        <div className="header-top">
          {data.phone && (
            <a className="header-phone" href={`tel:${data.phone.replace(/[^+\d]/g, '')}`}>
              <PhoneIcon />
              {data.phone}
            </a>
          )}
          <ul className="header-social">
            {links.map(({ key, label, Icon }) => (
              <li key={key}>
                <a href={data.social![key]!} aria-label={label}>
                  <Icon />
                </a>
              </li>
            ))}
            <BasketLink />
          </ul>
        </div>
      )}
      <nav className="header-nav" aria-label="Main" data-open={menuOpen}>
        {menu.length > 0 && (
          <button
            type="button"
            className="menu-toggle"
            aria-label="Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        )}
        {list('left')}
        {/* A full page load, like the other menu links. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="logo" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Sugarcoated by Lisa" width={359} height={73} />
        </a>
        {list('right')}
      </nav>
    </header>
  )
}
