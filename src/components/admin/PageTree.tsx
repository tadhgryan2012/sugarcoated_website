'use client'

import Link from 'next/link'
import React, { useEffect, useState } from 'react'

import { pageTree, type TreeNode, type TreePage } from '../../lib/pageTree'

import './PageTree.css'

const json = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(response.statusText)
  return response.json()
}

function Entry({ node }: { node: TreeNode }) {
  const { page, href, label, children } = node
  const line = (
    <span className="page-tree-line">
      {page ? (
        <>
          <a className="page-tree-name" href={`/visual-editor/${page.id}`}>
            {label}
          </a>
          <span className="page-tree-address">/{page.slug}</span>
          {page._status === 'draft' && <span className="page-tree-draft">Not published</span>}
          <a className="page-tree-settings" href={`/admin/collections/pages/${page.id}`}>
            Settings
          </a>
        </>
      ) : href ? (
        <a className="page-tree-name" href={href}>
          {label}
        </a>
      ) : (
        <span className="page-tree-group">{label}</span>
      )}
    </span>
  )

  return (
    <li>
      {children.length ? (
        <details open>
          <summary>{line}</summary>
          <ul>
            {children.map((child) => (
              <Entry key={child.key} node={child} />
            ))}
          </ul>
        </details>
      ) : (
        line
      )}
    </li>
  )
}

/** The list of pages, shown as a tree. */
export function PageTree() {
  const [loaded, setLoaded] = useState<{ pages: TreePage[]; tree: TreeNode[] }>()
  const [failed, setFailed] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    // `draft` gives each page as it was last saved, published or not.
    Promise.all([
      json('/api/pages?draft=true&pagination=false&depth=0&sort=title'),
      json('/api/globals/header?depth=0'),
      json('/api/globals/footer?depth=0'),
    ])
      .then(([pages, header, footer]) =>
        setLoaded({
          pages: pages.docs,
          tree: pageTree(pages.docs, header.menu ?? [], footer.quickLinks ?? []),
        }),
      )
      .catch(() => setFailed(true))
  }, [])

  const wanted = search.trim().toLowerCase()
  const shown: TreeNode[] | undefined = wanted
    ? loaded?.pages
        .filter((page) => `${page.title} /${page.slug}`.toLowerCase().includes(wanted))
        .map((page) => ({ key: String(page.id), label: page.title ?? '', page, children: [] }))
    : loaded?.tree

  return (
    <div className="page-tree gutter--left gutter--right">
      <header>
        <h1>Pages</h1>
        <Link
          className="btn btn--style-primary btn--size-small"
          href="/admin/collections/pages/create"
        >
          New page
        </Link>
      </header>
      <input
        type="search"
        aria-label="Find a page"
        placeholder="Find a page"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {failed && <p role="alert">The pages could not be loaded. Reload to try again.</p>}
      {!failed && !shown && <p>Loading…</p>}
      {shown?.length === 0 && <p>No page matches.</p>}
      <ul>
        {shown?.map((node) => (
          <Entry key={node.key} node={node} />
        ))}
      </ul>
    </div>
  )
}
