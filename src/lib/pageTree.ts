/** The pages of the site arranged the way a visitor finds them. */

export type TreePage = { id: number; title?: string | null; slug?: string | null; _status?: string }

type Link = { label: string; href: string; children?: { label: string; href: string }[] | null }

export type TreeNode = {
  key: string
  label: string
  /** The page it opens, if it is one. */
  page?: TreePage
  /** For what is edited somewhere else, such as the home page. */
  href?: string
  children: TreeNode[]
}

const address = (href: string) => href.replace(/^\/+|\/+$/g, '')

export function pageTree(pages: TreePage[], menu: Link[], footer: Link[]): TreeNode[] {
  const bySlug = new Map(pages.map((page) => [page.slug ?? '', page]))
  const placed = new Set<number>()

  // In the menu and footer a page goes by the name it has there, which is the shorter one.
  const node = (
    page: TreePage,
    key: string,
    children: TreeNode[] = [],
    label = page.title || 'No title',
  ): TreeNode => {
    placed.add(page.id)
    return { key, label, page, children }
  }

  const fromLink = (link: Link, key: string): TreeNode | null => {
    const children = (link.children ?? []).flatMap((child, i) => {
      const found = fromLink(child, `${key}-${i}`)
      return found ? [found] : []
    })
    if (link.href === '/') {
      return { key, label: link.label, href: '/admin/globals/home-page', children }
    }
    const page = bySlug.get(address(link.href))
    if (page) return node(page, key, children, link.label)
    return children.length ? { key, label: link.label, children } : null
  }

  const tree = menu.flatMap((link, i) => fromLink(link, `menu-${i}`) ?? [])

  const below = footer.flatMap((link, i) => {
    const page = bySlug.get(address(link.href))
    return page && !placed.has(page.id) ? [node(page, `footer-${i}`, [], link.label)] : []
  })
  if (below.length) tree.push({ key: 'footer', label: 'Footer links', children: below })

  // The rest by address, so that `school/welcome` sits under `school`.
  const rest = pages
    .filter((page) => !placed.has(page.id))
    .sort((a, b) => (a.slug ?? '').localeCompare(b.slug ?? ''))
  const made = new Map<string, TreeNode>()
  const others: TreeNode[] = []
  for (const page of rest) {
    const slug = page.slug ?? ''
    const item = node(page, `other-${page.id}`)
    made.set(slug, item)
    const parts = slug.split('/')
    let parent: TreeNode | undefined
    while (!parent && parts.length > 1) {
      parts.pop()
      parent = made.get(parts.join('/'))
    }
    ;(parent ? parent.children : others).push(item)
  }
  if (others.length) tree.push({ key: 'others', label: 'Not in the menu', children: others })

  return tree
}
