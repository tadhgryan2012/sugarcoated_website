import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'

import { safeHref } from '../../src/lib/links'
import { oldAddresses } from '../../src/lib/oldAddresses'
import config from '../../src/payload.config'
import { site } from './fetch'

const liveHost = /^(www\.)?sugarcoatedbylisa\.ie$/

/** A link as stored here: links to the live site lose its name. Fails on one that cannot work. */
export function localHref(href: string | null | undefined): string | undefined {
  if (!href?.trim()) return undefined
  const safe = safeHref(href)
  if (!safe || !URL.canParse(safe, site)) throw new Error(`Unsafe or broken link: ${href}`)
  const url = new URL(safe, site)
  if (!liveHost.test(url.hostname)) return safe
  if (url.pathname.startsWith('/wp-')) {
    throw new Error(`Link to a file on the live site, which will go away: ${href}`)
  }
  // Already an address on this site, perhaps only a #place on the page.
  if (!URL.canParse(safe) && !safe.startsWith('//')) return safe
  // An address to come back to after logging in is on this site too.
  for (const [name, value] of [...url.searchParams]) {
    if (value.startsWith(`${site}/`)) url.searchParams.set(name, value.slice(site.length))
  }
  const moved = oldAddresses[url.pathname.replace(/\/$/, '')]
  if (moved) return `${moved}/`
  return url.pathname + url.search + url.hash
}

const blockTags = 'p,div,ul,ol,li,blockquote,h1,h2,h3,h4,h5,h6,hr,section,article'
const isBlank = (node: Node) => !node.textContent?.replace(/[\s\u00a0\u200b]/g, '')

/** Text typed with a div for every line and an empty one between paragraphs. */
function joinLines(body: HTMLElement) {
  const isLine = (node: Element | null) => node?.matches('p.line') ?? false
  const lines = [...body.querySelectorAll('p.line')]
  if (!lines.some(isBlank)) return
  for (const line of lines) {
    const before = line.previousElementSibling
    if (isBlank(line) || !before || !isLine(before) || isBlank(before)) continue
    before.append(body.ownerDocument.createElement('br'), ...line.childNodes)
    line.remove()
  }
  for (const line of lines) if (isBlank(line)) line.remove()
}

/** Leaves plain paragraphs, headings, lists, links and emphasis, without the old site's markup. */
function clean(html: string, where: string, keepUnderline: boolean): HTMLElement {
  const { document } = new JSDOM(`<body>${html}</body>`).window
  const { body } = document

  body.querySelectorAll('script,style,noscript').forEach((node) => node.remove())
  const unknown = body.querySelector(
    'iframe,video,audio,object,embed,table,form,input,select,textarea,button,img,svg,canvas',
  )
  if (unknown) {
    throw new Error(`Cannot store <${unknown.localName}> inside text (${where})`)
  }

  for (const node of body.querySelectorAll<HTMLElement>('[style]')) {
    const { color, fontSize, textAlign } = node.style
    const decoration = (lines: string) =>
      new RegExp(`text-decoration[\\w-]*\\s*:[^;]*(${lines})`, 'i').test(
        node.getAttribute('style')!,
      )
    let underline = decoration('underline|line-through|overline')
    if (keepUnderline && decoration('underline')) {
      const tag = document.createElement('u')
      tag.append(...node.childNodes)
      node.append(tag)
      underline = decoration('line-through|overline')
    }
    const aligned = textAlign && !['left', 'start'].includes(textAlign)
    if (color || fontSize || underline || aligned) {
      if (isBlank(node)) continue
      console.warn(
        `  ${where}: dropped "${node.getAttribute('style')}" on "${node.textContent!.trim().slice(0, 40)}"`,
      )
    }
  }

  // List items hold words, not paragraphs.
  for (const paragraph of body.querySelectorAll('li > p, li > div')) {
    if (paragraph.previousSibling && !isBlank(paragraph.previousSibling)) {
      paragraph.before(document.createElement('br'))
    }
    paragraph.replaceWith(...paragraph.childNodes)
  }

  // A div with only words in it is a paragraph; any other div is just wrapping.
  for (const div of [...body.querySelectorAll('div,section,article')].reverse()) {
    if (div.querySelector(blockTags)) {
      div.replaceWith(...div.childNodes)
    } else {
      const paragraph = document.createElement('p')
      paragraph.className = 'line'
      paragraph.append(...div.childNodes)
      div.replaceWith(paragraph)
    }
  }
  joinLines(body)

  for (const node of body.querySelectorAll('*')) {
    for (const { name } of [...node.attributes]) {
      if (node.localName === 'a' && (name === 'href' || name === 'target')) continue
      node.removeAttribute(name)
    }
    if (node.localName === 'a') {
      const href = localHref(node.getAttribute('href'))
      if (href) node.setAttribute('href', href)
      else node.replaceWith(...node.childNodes)
    }
  }

  // Line breaks between the tags are not content.
  for (const parent of [body, ...body.querySelectorAll('ul,ol')]) {
    for (const node of [...parent.childNodes]) {
      if (node.nodeType === 3 && !node.textContent!.trim()) node.remove()
    }
  }
  while (body.firstChild && isBlank(body.firstChild)) body.firstChild.remove()
  while (body.lastChild && isBlank(body.lastChild)) body.lastChild.remove()

  return body
}

const wordsOf = (text: string) => text.replace(/[\s\u00a0]/g, '')

type LexicalNode = { type: string; text?: string; children?: LexicalNode[] }
const lexicalWords = (node: LexicalNode): string =>
  wordsOf(node.text ?? '') + (node.children ?? []).map(lexicalWords).join('')

/** The text in the form the editor stores, or nothing when there are no words. */
export async function toRichText(html: string, where: string, keepUnderline = false) {
  const body = clean(html, where, keepUnderline)
  if (isBlank(body)) return undefined

  const content = convertHTMLToLexical({
    editorConfig: await editorConfigFactory.default({ config: await config }),
    html: body.innerHTML,
    JSDOM: JSDOM as never,
  })
  // The converter leaves out what it does not know, so check that every word arrived.
  if (lexicalWords(content.root as LexicalNode) !== wordsOf(body.textContent!)) {
    throw new Error(`Some words were lost converting the text (${where})`)
  }
  return content
}
