/** Readers for parts of the live site that come from plugins other than its page builder. */

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/[\s\u00a0]+/g, ' ').trim() ?? ''

/** The questions of a Mailchimp sign-up form, and the words above them. */
export function signUpForm(el: Element, where: string) {
  // The whole widget, so that nothing beside the form is lost either.
  const form = el.cloneNode(true) as Element
  if (!form.querySelector('form')?.querySelector('.mc-field-group'))
    throw new Error(`Unknown HTML (${where})`)

  // The trap for robots, hidden values, and the empty places for messages.
  form
    .querySelectorAll('[aria-hidden=true],[hidden],input[type=hidden],script,style,noscript,link')
    .forEach((node) => node.remove())

  const fields = [...form.querySelectorAll('.mc-field-group')].map((group) => {
    const [input, ...others] = group.querySelectorAll('input,select,textarea')
    const label = group.querySelector('label')
    const star = label?.querySelector('.asterisk')
    star?.remove()
    const type = input?.getAttribute('type') ?? ''
    if (!words(label) || others.length || !['text', 'email'].includes(type)) {
      throw new Error(`Cannot store the question "${words(group)}" (${where})`)
    }
    if (input.getAttribute('value')) throw new Error(`Question already filled in (${where})`)
    const field = {
      label: words(label),
      type,
      required: Boolean(star) || input.hasAttribute('required'),
      width: 'full',
    }
    label!.remove()
    input.remove()
    return field
  })
  if (!fields.length) throw new Error(`Form without questions (${where})`)

  const note = form.querySelector('.indicates-required')
  const noteWords = words(note)
  note?.remove()
  const send = form.querySelector('input[type=submit]')
  const submitLabel = send?.getAttribute('value') || 'Submit'
  send?.remove()

  // Anything left over would be lost without a word.
  if (words(form) || form.querySelector('input,select,textarea,button,img,iframe')) {
    throw new Error(`Cannot store part of the form: "${words(form)}" (${where})`)
  }
  return { blockType: 'form', ...(noteWords && { note: noteWords }), fields, submitLabel }
}

/** The things for sale in a list of downloads: what a visitor sees, not the files. */
export function downloads(el: Element, where: string) {
  const left = el.cloneNode(true) as Element
  // Not shown until something is bought.
  left
    .querySelectorAll('script,style,noscript,.edd-cart-ajax-alert,.edd_go_to_checkout')
    .forEach((node) => node.remove())
  for (const item of left.querySelectorAll('.edd_download')) {
    for (const part of ['title', 'excerpt', 'image']) {
      item.querySelector(`.edd_download_${part}`)?.remove()
    }
    item.querySelector('.edd-add-to-cart-label')?.remove()
  }
  if (words(left) || left.querySelector('img,select,textarea,iframe')) {
    throw new Error(`Cannot store part of the shop: "${words(left)}" (${where})`)
  }

  const items = [...el.querySelectorAll('.edd_download')].map((item) => {
    const title = words(item.querySelector('.edd_download_title'))
    const text = words(item.querySelector('.edd_download_excerpt'))
    const button = words(item.querySelector('.edd-add-to-cart-label'))
    const href = item.querySelector('.edd_download_title a')?.getAttribute('href')
    if (!title || !button || !href) throw new Error(`Cannot store "${words(item)}" (${where})`)
    return { title, text, button, href, img: item.querySelector('.edd_download_image img') }
  })
  if (!items.length) throw new Error(`Nothing for sale (${where})`)
  return items
}

/** The colour of the first line of a text, when only that line has one, and the line cut off. */
export function colouredStart(html: string, document: Document) {
  const body = document.createElement('div')
  body.innerHTML = html
  const first = [...body.children].find((child) => words(child))
  const span = first?.querySelector<HTMLElement>('span[style*="color"]')
  if (!first || !span?.style.color || words(span) !== words(first)) return undefined
  const [r, g, b] = span.style.color.match(/\d+/g)?.map(Number) ?? []
  if (b === undefined) return undefined
  const colour = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
  span.style.removeProperty('color')
  const start = first.outerHTML
  first.remove()
  return { colour, start, rest: body.innerHTML }
}

/** Text cut at its tables: pieces of HTML, and each table as rows of cells. */
export function splitTables(container: Element, where: string) {
  const rest = container.cloneNode(true) as Element
  const { ownerDocument } = rest
  const pieces: ({ html: string } | { rows: string[][] })[] = []

  for (let table = rest.querySelector('table'); table; table = rest.querySelector('table')) {
    const bad = table.querySelector('table,img,a,ul,ol,[colspan]:not([colspan="1"]),[rowspan]')
    if (bad) throw new Error(`Cannot store <${bad.localName}> in a table (${where})`)

    const before = ownerDocument.createRange()
    before.setStart(rest, 0)
    before.setEndBefore(table)
    const piece = ownerDocument.createElement('div')
    piece.append(before.extractContents())
    const rows = [...table.querySelectorAll('tr')].map((row) => [...row.children].map(words))
    if (rows.flat().join('').replace(/\s/g, '') !== words(table).replace(/\s/g, '')) {
      throw new Error(`Some words of a table would be lost (${where})`)
    }
    pieces.push({ html: piece.innerHTML }, { rows })
    table.remove()
  }
  return [...pieces, { html: rest.innerHTML }]
}
