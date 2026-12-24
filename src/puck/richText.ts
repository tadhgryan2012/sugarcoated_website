/*
 * Payload keeps formatted text as a tree (Lexical); the editor on the page works in HTML.
 * Only what the site's text uses is turned back: paragraphs, headings, lists, links, line
 * breaks and bold, italic, struck and underlined words.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Node = Record<string, any>

// Lexical keeps these as bits of one number. The order is the order the tags are nested in.
const marks = [
  { bit: 1, tag: 'strong', also: ['b'] },
  { bit: 2, tag: 'em', also: ['i'] },
  { bit: 4, tag: 's', also: ['del', 'strike'] },
  { bit: 8, tag: 'u', also: [] },
]

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function inline(node: Node): string {
  if (node.type === 'linebreak') return '<br>'
  if (node.type === 'text') {
    return marks.reduceRight(
      (html, { bit, tag }) => (node.format & bit ? `<${tag}>${html}</${tag}>` : html),
      escape(node.text),
    )
  }
  const inside = (node.children ?? []).map(inline).join('')
  if (node.type !== 'link' && node.type !== 'autolink') return inside
  const { fields = {} } = node
  const slug = fields.doc?.value?.slug
  const href = fields.linkType === 'internal' ? (slug ? `/${slug}` : '') : (fields.url ?? '')
  const target = fields.newTab ? ' target="_blank"' : ''
  return `<a href="${escape(href)}"${target}>${inside}</a>`
}

function block(node: Node): string {
  const children: Node[] = node.children ?? []
  if (node.type === 'list') {
    const tag = node.listType === 'number' ? 'ol' : 'ul'
    let items = ''
    for (const item of children) {
      const lists = item.children.filter((c: Node) => c.type === 'list').map(block)
      const words = item.children.filter((c: Node) => c.type !== 'list')
      const text = words.length ? `<p>${words.map(inline).join('')}</p>` : ''
      // A list inside a list is an item of its own in Lexical, and part of one in HTML.
      if (!words.length && items) items = `${items.slice(0, -5)}${lists.join('')}</li>`
      else items += `<li>${text}${lists.join('')}</li>`
    }
    return `<${tag}>${items}</${tag}>`
  }
  const tag = node.type === 'heading' ? node.tag : 'p'
  return `<${tag}>${children.map(inline).join('')}</${tag}>`
}

export const lexicalToHtml = (value: any): string =>
  (value?.root?.children ?? []).map(block).join('')

const common = { direction: null, format: '' as const, indent: 0, version: 1 }

const textNode = (text: string, format: number) => ({
  type: 'text',
  text,
  format,
  detail: 0,
  mode: 'normal',
  style: '',
  version: 1,
})

function inlineFrom(element: ChildNode, format: number): Node[] {
  if (element.nodeType === 3) {
    return element.textContent ? [textNode(element.textContent, format)] : []
  }
  if (!(element instanceof window.Element)) return []
  const name = element.tagName.toLowerCase()
  if (name === 'br') return [{ type: 'linebreak', version: 1 }]
  const mark = marks.find((m) => m.tag === name || m.also.includes(name))
  const within = Array.from(element.childNodes).flatMap((child) =>
    inlineFrom(child, format | (mark?.bit ?? 0)),
  )
  if (name !== 'a') return within
  const fields = {
    linkType: 'custom',
    url: element.getAttribute('href') ?? '',
    newTab: element.getAttribute('target') === '_blank',
  }
  return [{ ...common, type: 'link', version: 3, fields, children: within }]
}

const inlineAll = (element: Element) =>
  Array.from(element.childNodes).flatMap((child) => inlineFrom(child, 0))

function paragraph(children: Node[]) {
  return { ...common, type: 'paragraph', textFormat: 0, textStyle: '', children }
}

function listFrom(list: Element, depth: number): Node {
  const ordered = list.tagName === 'OL'
  const items: Node[] = []
  const add = (children: Node[]) =>
    items.push({ ...common, type: 'listitem', value: items.length + 1, indent: depth, children })
  for (const li of Array.from(list.children)) {
    const inner = Array.from(li.children).filter((c) => c.tagName === 'UL' || c.tagName === 'OL')
    const words = Array.from(li.childNodes)
      .filter((c) => !inner.includes(c as Element))
      .flatMap((c) =>
        c instanceof window.Element && c.tagName === 'P' ? inlineAll(c) : inlineFrom(c, 0),
      )
    if (words.length || !inner.length) add(words)
    for (const nested of inner) add([listFrom(nested, depth + 1)])
  }
  return {
    ...common,
    type: 'list',
    listType: ordered ? 'number' : 'bullet',
    tag: ordered ? 'ol' : 'ul',
    start: 1,
    children: items,
  }
}

export function htmlToLexical(html: string) {
  const body = new window.DOMParser().parseFromString(html, 'text/html').body
  const children = Array.from(body.children).map((element): Node => {
    const name = element.tagName.toLowerCase()
    if (name === 'ul' || name === 'ol') return listFrom(element, 0)
    if (/^h[1-6]$/.test(name)) {
      return { ...common, type: 'heading', tag: name, children: inlineAll(element) }
    }
    return paragraph(inlineAll(element))
  })
  return {
    root: { ...common, type: 'root', children: children.length ? children : [paragraph([])] },
  }
}
