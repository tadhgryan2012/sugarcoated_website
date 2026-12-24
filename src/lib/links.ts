/**
 * The address if it is safe to link to: a page on this site, or a web, email or phone link.
 * Anything else, such as `javascript:`, gives nothing.
 */
export function safeHref(href?: string | null): string | undefined {
  // Browsers ignore these characters, so "java\nscript:" would still run.
  const value = href?.replace(/[\u0000-\u001F\u007F]/g, '').trim()
  if (!value) return undefined
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1].toLowerCase()
  if (scheme && !['http', 'https', 'mailto', 'tel'].includes(scheme)) return undefined
  return value
}

/** An address as it is typed by hand, made into one that works. */
export function address(typed: string) {
  const value = typed.trim()
  if (!value) return ''
  if (/^(\/|#|https?:|mailto:|tel:)/i.test(value)) return value
  if (/^[^\s/]+@[^\s/]+\.[^\s/]+$/.test(value)) return `mailto:${value}`
  return /^[^\s/]+\.[a-z]{2,}(\/|$)/i.test(value) ? `https://${value}` : `/${value}`
}

export type LinkFields = {
  linkType?: string
  url?: string | null
  newTab?: boolean | null
  doc?: { relationTo?: string; value?: unknown } | null
}

/** Where a link inside formatted text goes. */
export function linkHref({ linkType, url, doc }: LinkFields) {
  if (linkType !== 'internal') return safeHref(url)
  const slug = (doc?.value as { slug?: string } | null | undefined)?.slug
  if (!slug) return undefined
  return safeHref(doc?.relationTo === 'products' ? `/product/${slug}` : `/${slug}`)
}
