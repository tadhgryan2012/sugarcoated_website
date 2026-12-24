import { describe, expect, it } from 'vitest'

import { pageTree, type TreeNode } from '../../src/lib/pageTree'

const page = (slug: string) => ({ id: slug.length, title: slug.toUpperCase(), slug })

const shape = (nodes: TreeNode[]): unknown[] =>
  nodes.map((node) => (node.children.length ? [node.label, shape(node.children)] : node.label))

describe('Pages shown as a tree', () => {
  it('follows the site menu, then the footer, then whatever is left', () => {
    const menu = [
      { label: 'HOME', href: '/' },
      { label: 'SERVICES', href: '#', children: [{ label: 'Weddings', href: '/weddings/' }] },
      { label: 'SHOP', href: '/shop/' },
      { label: 'ABOUT ME', href: '/about-me' },
    ]
    const footer = [
      { label: 'FAQ', href: '/faq/' },
      { label: 'About', href: '/about-me/' },
    ]
    const pages = [
      'home',
      'weddings',
      'about-me',
      'faq',
      'school',
      'school/welcome',
      'lost/child',
    ].map(page)

    expect(shape(pageTree(pages, menu, footer))).toEqual([
      // The home page is the page at "home"; the shop is not a page and has none under it.
      'HOME',
      // In the menu a page goes by its name there.
      ['SERVICES', ['Weddings']],
      'ABOUT ME',
      ['Footer links', ['FAQ']],
      // A page whose address starts with another's sits under it.
      ['Not in the menu', ['LOST/CHILD', ['SCHOOL', ['SCHOOL/WELCOME']]]],
    ])
  })

  it('keeps a page that is in the menu and also heads a group of others', () => {
    const menu = [{ label: 'CAKES', href: '/cakes', children: [{ label: 'W', href: '/weddings' }] }]
    const tree = pageTree(['cakes', 'weddings'].map(page), menu, [])
    expect(shape(tree)).toEqual([['CAKES', ['W']]])
    expect(tree[0].page?.slug).toBe('cakes')
  })
})
