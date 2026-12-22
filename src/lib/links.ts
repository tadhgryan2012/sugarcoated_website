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
