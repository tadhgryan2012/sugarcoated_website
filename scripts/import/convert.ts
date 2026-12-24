import { JSDOM } from 'jsdom'

import type { SeedImage } from '../../src/seed/upload'
import { colouredStart, downloads, signUpForm, splitTables } from './parts'
import { nothingLeft, orderDetails, productTabs } from './products'
import { isRestricted, isThirdParty } from './restricted'
import { site } from './fetch'
import { localHref, toRichText } from './richText'
import { pixels, sides, type Part, type Styles } from './styles'

/** The sections the live shop has. */
const liveSections = ['booking-links', 'workshops', 'products', 'downloads', 'gift-card']

/** A picture to fetch: where it can be found, smallest first, and how wide it will be shown. */
export type ImageRequest = {
  sources: { url: string; width: number }[]
  alt: string
  width: number
}

type Input = {
  path: string
  html: string
  styles: Styles
  image: (request: ImageRequest) => SeedImage | Promise<SeedImage>
  /** Stores a drawing from the page itself under this name. */
  icon: (name: string, svg: string) => SeedImage | Promise<SeedImage>
  /** Stores a document of the live site, such as a PDF. */
  file: (url: string, title: string) => SeedImage | Promise<SeedImage>
  /** The live list of posts (introductions, authors) or products (their order). */
  listing?: string
}

type Block = { blockType: string; [key: string]: unknown }
type Box = 'pink' | 'white'
type Column = { width: string; box?: Box; hideOnPhone?: true; blocks: Block[] }
type Row = {
  background?: string
  backgroundImage?: SeedImage
  backgroundFit?: 'whole'
  edge?: 'zigzag' | 'clouds'
  width?: 'wide' | 'narrow'
  align?: 'top'
  reverseOnPhone?: true
  /** Empty space in pixels, turned into a preset at the end. */
  above: number
  below: number
  columns: Column[]
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/[\s\u00a0]+/g, ' ').trim() ?? ''

/** The words with their line breaks, and an empty line between paragraphs. */
function lines(node: Element | null) {
  if (!node) return ''
  const copy = node.cloneNode(true) as Element
  const texts = copy.ownerDocument.createTreeWalker(copy, 4 /* text */)
  while (texts.nextNode()) {
    // A line that ends in the source is only a space.
    texts.currentNode.textContent = texts.currentNode.textContent!.replace(/[\s\u00a0]+/g, ' ')
  }
  copy.querySelectorAll('br').forEach((tag) => tag.replaceWith('\n'))
  copy.querySelectorAll('li').forEach((tag) => tag.before('\n'))
  copy.querySelectorAll('p,div,ul,ol,h1,h2,h3,h4,h5,h6').forEach((tag) => {
    tag.before('\n\n')
    tag.after('\n\n')
  })
  return copy
    .textContent!.replace(/ +/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const closest = <T extends string>(value: number, options: Record<T, number>) =>
  (Object.keys(options) as T[]).reduce((best, option) =>
    Math.abs(options[option] - value) < Math.abs(options[best] - value) ? option : best,
  )

const columnWidths = {
  quarter: 25,
  third: 33.33,
  half: 50,
  twoThirds: 66.67,
  threeQuarters: 75,
  full: 100,
}

const kindOf = (el: Element) => el.getAttribute('data-element_type')
const typeOf = (el: Element) => el.getAttribute('data-widget_type')?.replace(/\.[^.]*$/, '')
const idOf = (el: Element) => el.getAttribute('data-id') ?? ''
const isWidget = (el: Element) => kindOf(el) === 'widget'
const settingsOf = (el: Element) => JSON.parse(el.getAttribute('data-settings') || '{}')

/** The elements directly inside this one, looking through plain wrappers. */
function childrenOf(el: Element): Element[] {
  return [...el.children].flatMap((child) =>
    child.classList.contains('elementor-element') ? child : childrenOf(child),
  )
}

function hiddenOn(el: Element) {
  const has = (...names: string[]) =>
    names.some((n) => el.classList.contains(`elementor-hidden-${n}`))
  return { computer: has('desktop'), phone: has('mobile', 'phone') }
}

export async function convertDocument(input: Input) {
  const { path, html, styles, image, icon, file, listing } = input
  const { document } = new JSDOM(html).window
  const siteTitle = / - Sugarcoated by Lisa$/
  const pageTitle = document.title.replace(siteTitle, '').trim()
  const warn = (el: Element, message: string) =>
    console.warn(`  ${path} ${typeOf(el) ?? kindOf(el)} ${idOf(el)}: ${message}`)

  // Taken out before anything is read, so no empty place is left where they were.
  for (const el of document.querySelectorAll('[data-widget_type^="image."]')) {
    const src = el.querySelector('img')?.getAttribute('src')
    if (!src || !isThirdParty(src)) continue
    warn(el, `someone else's picture left out: ${src}`)
    el.remove()
  }

  // The cake school page is laid out like a page, though it sits among the posts.
  const isPost = /^(blog|cakeschool)\//.test(path) && path !== 'cakeschool/sugarcoated-cake-school'

  /** Live headings and text are brown on white; on a pink row the preset is already light. */
  function colour(el: Element, part: Part, background: string | undefined, usual: string) {
    return colourPreset(el, styles.get(idOf(el), 'color', part)?.toLowerCase(), background, usual)
  }

  function colourPreset(
    el: Element,
    value: string | undefined,
    background: string | undefined,
    usual: string,
  ) {
    const onColour = background === 'pink' || background === 'plum'
    if (!value) return onColour ? 'dark' : 'default'
    if (value === usual) return onColour ? 'dark' : 'default'
    if (['#fff', '#ffffff', '#fceeee', '#ffe8ee'].includes(value)) {
      return onColour ? 'default' : 'white'
    }
    const preset = {
      '#d6acae': 'pink',
      '#794054': 'plum',
      '#eec466': 'gold',
      '#bf778f': 'rose',
      '#000': 'dark',
      '#000000': 'dark',
      '#1a1a1a': 'dark',
      '#020101': 'dark',
      '#454545': 'dark',
      '#533537': 'default',
      '#7c5e60': 'default',
    }[value]
    if (!preset) warn(el, `no preset for the text colour ${value}`)
    return preset ?? 'default'
  }

  function backgroundColour(el: Element) {
    const value = (
      styles.get(idOf(el), 'background-color') ?? styles.get(idOf(el), 'background')
    )?.toLowerCase()
    if (!value || /^(#fff(fff)?|transparent|none)$/.test(value)) return undefined
    if (value.startsWith('transition')) return undefined
    const preset = {
      '#d6acae': 'pink',
      '#fceeee': 'blush',
      '#794054': 'plum',
      '#e6e6e6': 'grey',
      '#cfcfcf': 'silver',
      '#794154': 'plum',
    }[value]
    if (!preset) warn(el, `no preset for the background ${value}`)
    return preset
  }

  function align(el: Element) {
    const value =
      styles.get(idOf(el), 'text-align') ??
      /elementor-align-(\w+)/.exec(el.className)?.[1] ??
      'left'
    if (['left', 'center', 'right'].includes(value)) return value
    if (value !== 'start' && value !== 'justify') warn(el, `no preset for alignment ${value}`)
    return 'left'
  }

  const size = (ratio: number) =>
    closest(ratio, { small: 0.875, normal: 1, large: 1.25, xlarge: 1.6 })

  function font(el: Element, part: Part, usual: string) {
    const value = styles.get(idOf(el), 'font-family', part)
    if (!value) return usual
    if (/Crimson/i.test(value)) return 'heading'
    if (/Dosis/i.test(value)) return 'card'
    if (!/Poppins/i.test(value)) warn(el, `no preset for the lettering ${value}`)
    return 'body'
  }

  /** What to call a picture that has no description: the heading it belongs to. */
  function describe(el: Element) {
    for (let at: Element | null = el; at; at = at.parentElement) {
      if (!['section', 'container'].includes(kindOf(at) ?? '')) continue
      const title = words(at.querySelector('.elementor-heading-title'))
      if (title) return title
    }
    return sentenceCase(pageTitle)
  }

  const uploads = (url: string | null | undefined) =>
    Boolean(url && /\/wp-content\/uploads\/.*\.(jpe?g|png|webp|gif|avif)$/i.test(url))

  function pictureOf(img: Element, alt: string, width: number) {
    const sources = new Map<string, number>()
    for (const entry of (img.getAttribute('srcset') ?? '').split(/,\s+/)) {
      const [url, size] = entry.trim().split(/\s+/)
      if (uploads(url) && size?.endsWith('w')) sources.set(url, parseInt(size, 10))
    }
    const src = img.getAttribute('src')
    if (src && uploads(src) && !sources.has(src)) {
      const named = /-(\d+)x\d+\.\w+$/.exec(src)?.[1]
      sources.set(src, Number(named ?? img.getAttribute('width') ?? 0))
    }
    return image({
      sources: [...sources]
        .map(([url, width]) => ({ url, width }))
        .sort((a, b) => a.width - b.width),
      alt,
      width,
    })
  }

  async function gallery(el: Element): Promise<Block> {
    const settings = settingsOf(el)
    const tabs = [...el.querySelectorAll('.elementor-gallery-title')].map(words)
    const images = []
    for (const item of el.querySelectorAll('.e-gallery-item')) {
      const picture = item.querySelector('.e-gallery-image')!
      if (words(item.querySelector('.elementor-gallery-item__description'))) {
        throw new Error(`Cannot store gallery descriptions (${path} gallery ${idOf(el)})`)
      }
      const group = tabs[parseInt(item.getAttribute('data-e-gallery-tags') ?? '', 10)]
      const caption = words(item.querySelector('.elementor-gallery-item__title'))
      const small = picture.getAttribute('data-thumbnail')!
      const full = item.getAttribute('href')
      const sources = [{ url: small, width: Number(picture.getAttribute('data-width')) }]
      if (full && uploads(full)) sources.push({ url: full, width: Infinity })
      images.push({
        image: await image({
          sources,
          alt: picture.getAttribute('aria-label') || caption || group || describe(el),
          width: 600,
        }),
        ...(caption && { caption }),
        ...(group && { group }),
      })
    }
    if (!images.length) throw new Error(`Empty gallery (${path} gallery ${idOf(el)})`)

    let shape = 'natural'
    if (settings.gallery_layout === 'grid') {
      const [w, h] = String(settings.aspect_ratio ?? '3:2')
        .split(':')
        .map(Number)
      shape = w === h ? 'square' : w < h ? 'tall' : 'wide'
    } else if (settings.gallery_layout !== 'masonry') {
      warn(el, `gallery layout ${settings.gallery_layout} shown with natural shapes`)
    }
    const columns = String(Math.min(5, Math.max(2, Number(settings.columns ?? 4))))
    return { blockType: 'gallery', columns, shape, images }
  }

  async function featureBox(el: Element) {
    const img = el.querySelector('img')
    const title = lines(el.querySelector('.elementor-image-box-title'))
    return {
      ...(img && { image: await pictureOf(img, img.getAttribute('alt') || title, 300) }),
      title,
      text: lines(el.querySelector('.elementor-image-box-description')),
      href: localHref(el.querySelector('a')?.getAttribute('href')),
    }
  }

  /** The answers under questions that open when pressed. Only words, then pictures. */
  async function questions(el: Element): Promise<Block> {
    const items = []
    for (const item of el.querySelectorAll('.elementor-toggle-item,.elementor-accordion-item')) {
      const question = words(item.querySelector('.elementor-tab-title'))
      const content = item.querySelector('.elementor-tab-content')
      const where = `the answer to "${question}" (${path} ${typeOf(el)} ${idOf(el)})`
      const unknown = [...(content?.querySelectorAll('*') ?? [])].find(
        (tag) => !['p', 'br', 'img', 'div', 'span'].includes(tag.localName),
      )
      if (unknown) throw new Error(`Cannot store <${unknown.localName}> in ${where}`)

      const images = []
      for (const img of content?.querySelectorAll('img') ?? []) {
        const after = document.createRange()
        after.setStartAfter(img)
        after.setEndAfter(content!)
        if (after.toString().trim()) throw new Error(`Words below a picture in ${where}`)
        images.push({ image: await pictureOf(img, img.getAttribute('alt') || question, 1000) })
      }
      const answer = lines(content)
      if (!question || (!answer && !images.length)) throw new Error(`Nothing in ${where}`)
      items.push({ question, ...(answer && { answer }), ...(images.length && { images }) })
    }
    if (!items.length) throw new Error(`No questions (${path} ${typeOf(el)} ${idOf(el)})`)
    return { blockType: 'faq', items }
  }

  function comments(el: Element): Block {
    const items = []
    for (const slide of el.querySelectorAll('.swiper-slide:not(.swiper-slide-duplicate)')) {
      const quote = lines(slide.querySelector('.elementor-testimonial__text'))
      const name = words(slide.querySelector('.elementor-testimonial__name'))
      const solid = (text: string) => text.replace(/\s/g, '')
      const rest = solid(words(slide)) !== solid(quote + name)
      if (!quote || slide.querySelector('img') || rest) {
        throw new Error(`Cannot store the comment "${words(slide)}" (${path} ${idOf(el)})`)
      }
      items.push({ quote, name })
    }
    if (!items.length) throw new Error(`No comments (${path} ${idOf(el)})`)
    return { blockType: 'testimonials', items }
  }

  /** A column for a box with an icon, a title and text. */
  async function iconBox(el: Element, width: string, background?: string): Promise<Column> {
    const where = `${path} icon-box ${idOf(el)}`
    if (el.querySelector('a')) throw new Error(`Cannot store a linked box (${where})`)
    const blocks: Block[] = []

    const svg = el.querySelector('svg')
    if (svg) {
      const name = /\be-fa[a-z]-([a-z0-9-]+)/.exec(svg.getAttribute('class') ?? '')?.[1]
      if (!name) throw new Error(`Icon without a name (${where})`)
      blocks.push({ blockType: 'image', image: await icon(name, svg.outerHTML), width: 'icon' })
    }
    const title = el.querySelector('.elementor-icon-box-title')
    if (words(title)) {
      blocks.push({
        blockType: 'heading',
        text: lines(title),
        level: '3',
        size: size((pixels(styles.get(idOf(el), 'font-size', 'iconTitle')) || 38) / 28),
        font: 'heading',
        colour: background === 'pink' || background === 'plum' ? 'dark' : 'default',
        align: 'center',
      })
    }
    const rest = (el.querySelector('.elementor-widget-container') ?? el).cloneNode(true) as Element
    rest.querySelectorAll('.elementor-icon-box-icon,.elementor-icon').forEach((n) => n.remove())
    rest.querySelector('.elementor-icon-box-title')?.remove()
    const content = await toRichText(rest.innerHTML, where)
    if (content) blocks.push({ blockType: 'richText', content })
    return { width, blocks }
  }

  /** A picture's width: a share of its column, or in pixels. */
  function pictureWidth(el: Element) {
    let value = styles.get(idOf(el), 'width', 'image')
    // In a post, a smaller copy without a width of its own fits in 300 by 300 pixels.
    if (!value && isPost && el.querySelector('img.size-medium')) return 'thumb'
    value ??= '100%'
    const around = el.parentElement?.closest('[data-element_type="container"]')
    const share = parseFloat((around && styles.get(idOf(around), '--width')) ?? '')
    // In a narrow column a share is much less.
    if (share <= 30 && parseFloat(value) < 90 && value.endsWith('%')) {
      value = `${parseFloat(value) * 2.7}px`
    }
    if (!value.endsWith('px')) {
      return closest(parseFloat(value), { tiny: 4, small: 39, medium: 85, full: 100 })
    }
    const wide = { tiny: 100, small: 200, medium: 434, full: 1100 }
    const log = Object.entries(wide).map(([name, width]) => [name, Math.log(width)])
    return closest(Math.log(pixels(value)), Object.fromEntries(log) as typeof wide)
  }

  /** An icon on its own, in its colour. */
  async function iconBlock(el: Element, where: string): Promise<Block> {
    const svg = el.querySelector('svg')
    const name = /\be-fa[a-z]-([a-z0-9-]+)/.exec(svg?.getAttribute('class') ?? '')?.[1]
    if (!svg || !name || el.querySelector('a')) throw new Error(`Cannot store the icon (${where})`)
    const fill = styles.get(idOf(el), 'fill', 'icon')?.toLowerCase()
    if (fill && !/^#[0-9a-f]{3,6}$/.test(fill)) throw new Error(`Icon colour ${fill} (${where})`)
    if (fill) svg.setAttribute('fill', fill)
    const stored = await icon(fill ? `${name}-${fill.slice(1)}` : name, svg.outerHTML)
    return {
      blockType: 'image',
      image: { ...stored, alt: name.replaceAll('-', ' ') },
      width: 'icon',
    }
  }

  /** A list with an icon before each line. */
  async function iconList(el: Element, background: string | undefined, where: string) {
    if (el.querySelector('a')) throw new Error(`Cannot store links in a list (${where})`)
    const lines = [...el.querySelectorAll('.elementor-icon-list-text')]
    const icons = [...el.querySelectorAll('.elementor-icon-list-icon svg')]
    if (icons.some((svg) => !/arrow/.test(svg.getAttribute('class') ?? ''))) {
      warn(el, 'the icons of the list are shown as arrows')
    }
    const bold = Number(styles.get(idOf(el), 'font-weight', 'listText')) >= 600
    const items = lines.map(
      (line) => `<li>${bold ? `<b>${line.innerHTML}</b>` : line.innerHTML}</li>`,
    )
    const content = await toRichText(`<ul>${items.join('')}</ul>`, where)
    if (!content) throw new Error(`Empty list (${where})`)
    return {
      blockType: 'richText',
      content,
      size: size((pixels(styles.get(idOf(el), 'font-size', 'listText')) || 16) / 16),
      font: 'body',
      colour: colour(el, 'listText', background, '#7c5e60'),
      align: 'left',
      bullets: el.querySelector('.elementor-inline-items') ? 'arrowsInline' : 'arrows',
      ...indent(el),
    }
  }

  /** Text can have wide margins of its own on computers. */
  const indent = (el: Element) =>
    sides(styles.get(idOf(el), 'padding', 'contents'))[3] >= 60 && { indent: true }

  /** A form narrower than its column. */
  const narrow = (el: Element, block: Block) =>
    parseFloat(styles.get(idOf(el), '--container-widget-width') ?? '') < 75 ||
    sides(styles.get(idOf(el), 'padding', 'contents'))[3] >= 150
      ? { ...block, width: 'narrow' }
      : block

  /** Things for sale, each in a column with a button to its own page. */
  async function shopRow(el: Element, base: Omit<Row, 'columns'>): Promise<Row> {
    const where = `${path} ${typeOf(el)} ${idOf(el)}`
    const items = downloads(el, where)
    if (items.length > 4) throw new Error(`More than four things side by side (${where})`)
    const width = closest(100 / Math.max(3, items.length), columnWidths)
    const columns: Column[] = []
    for (const { title, text, button, href, img } of items) {
      const blocks: Block[] = []
      if (img) {
        const image = await pictureOf(img, img.getAttribute('alt') || title, 300)
        blocks.push({
          blockType: 'image',
          image,
          width: 'small',
          align: 'left',
          href: localHref(href),
        })
      }
      blocks.push({
        blockType: 'heading',
        text: title,
        level: '3',
        size: size(38 / 28),
        font: 'heading',
        colour: 'default',
        align: 'left',
      })
      const content =
        text &&
        (await toRichText(`<p>${text.replace(/[&<]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>`, where))
      if (content) blocks.push({ blockType: 'richText', content })
      blocks.push({ blockType: 'button', label: button, href: localHref(href), align: 'left' })
      columns.push({ width, blocks })
    }
    return { ...base, align: 'top', columns }
  }

  /** The title and introduction of a form go above it. */
  /** The texts above the questions of a form. One anywhere else stops the import. */
  function introductions(el: Element) {
    const first = el.querySelector('div.frm_form_field')
    return [...el.querySelectorAll('.frm_form_fields > fieldset > .frm_description')].filter(
      (node) => first && node.compareDocumentPosition(first) & 4 /* first comes later */,
    )
  }

  async function formBlocks(el: Element): Promise<Block[]> {
    const title = el.querySelector('.frm_form_title')
    const block = narrow(el, form(el))
    const intro = await toRichText(
      introductions(el)
        .map((node) => node.innerHTML)
        .join(''),
      `${path} form ${idOf(el)}`,
    )
    const rest = [
      ...(intro ? [{ blockType: 'richText', content: intro, size: 'small' }] : []),
      block,
    ]
    if (!words(title) || title!.classList.contains('frm_screen_reader')) return rest
    const heading = {
      blockType: 'heading',
      text: lines(title),
      level: '3',
      size: size(40 / 28),
      font: 'heading',
      colour: 'default',
      align: 'left',
    }
    return [heading, ...rest]
  }

  function form(el: Element): Block {
    const fields = []
    // Everything a visitor sees has to end up in here, or it would be lost without a word.
    const used = new Set<Element>(
      el.querySelectorAll('script,style,noscript,.frm_screen_reader,input[type=hidden]'),
    )
    const title = el.querySelector('.frm_form_title')
    for (const above of [title, ...introductions(el)]) if (above) used.add(above)
    // The trap for robots, with its label.
    for (const trap of el.querySelectorAll('.frm_verify')) used.add(trap.parentElement!)

    for (const field of el.querySelectorAll('div.frm_form_field')) {
      const fail = (what: string) => {
        throw new Error(`Cannot store ${what} (${path} form ${idOf(el)}, "${words(field)}")`)
      }
      // Already read with the question it is part of.
      if (field.matches('.frm_form_field .frm_form_field')) continue
      const parts = [...field.querySelectorAll('.frm_form_field:not(input)')]
      const inputs = [...field.querySelectorAll('input:not([type=hidden]),select,textarea')]
      if (!inputs.length) {
        if (!field.querySelector('.frm_button_submit,[type=submit]') && words(field)) fail('text')
        continue
      }
      const [input] = inputs
      const several = inputs.length > 1 && inputs.every((i) => i.matches('[type=checkbox]'))
      const name =
        parts.map((part) => words(part.querySelector('label'))).join() === 'First Name,Last Name' &&
        inputs.length === 2
      if (parts.length && !name) fail('a group of questions')
      if (inputs.length > 1 && !several && !name) fail('a question with several boxes')
      const question = field.querySelector('.frm_primary_label')
      const label = question?.cloneNode(true) as Element | undefined
      label?.querySelector('.frm_required')?.remove()
      if (!words(label)) fail('a question without words')

      const kind =
        input.localName === 'input' ? (input.getAttribute('type') ?? 'text') : input.localName
      const type = name ? 'name' : several ? 'checkboxes' : ({ url: 'text' }[kind] ?? kind)
      const known = 'text,name,email,tel,textarea,select,checkbox,checkboxes,date,number'
      if (!known.split(',').includes(type)) fail(`a ${kind} box`)

      const choices = [...input.querySelectorAll('option')]
      const ticked = !several && input.hasAttribute('checked')
      const answered = inputs.some((box) =>
        box.matches('[type=checkbox]')
          ? several && box.hasAttribute('checked')
          : box.localName === 'textarea'
            ? words(box)
            : box.getAttribute('value'),
      )
      if (answered || choices.findIndex((option) => option.hasAttribute('selected')) > 0) {
        fail('a question that is already filled in')
      }
      // A first choice without a value only asks to choose. On the live site it can be empty.
      const ask = choices[0]?.getAttribute('value') === '' ? choices.shift() : undefined
      const placeholder = ask ? words(ask) || 'Please choose' : input.getAttribute('placeholder')

      const options = choices.map(words).filter(Boolean)
      for (const box of inputs) {
        const label = type.startsWith('checkbox') ? box.closest('label') : null
        if (several) options.push(words(label) || fail('a tick box without words'))
        else if (words(label) && label !== question) fail('words beside a tick box')
        if (label) used.add(label)
        used.add(box)
      }
      used.add(question!)
      for (const part of parts) used.add(part)

      const hints = [...field.querySelectorAll(':scope > .frm_description')]
      for (const hint of hints) used.add(hint)
      const help = hints.map(lines).filter(Boolean).join('\n')
      fields.push({
        label: words(label),
        type,
        required: field.classList.contains('frm_required_field'),
        width: /\bfrm(6|_half)\b/.test(field.className) ? 'half' : 'full',
        ...(placeholder && { placeholder }),
        ...(options.length && { options: options.join('\n') }),
        ...(ticked && { ticked }),
        ...(help && { help }),
      })
    }
    if (!fields.length) throw new Error(`Form without questions (${path} form ${idOf(el)})`)
    const button = el.querySelector('button[type=submit]')
    if (button) used.add(button)

    const isUsed = (node: Node | null): boolean =>
      node !== null && (used.has(node as Element) || isUsed(node.parentNode))
    const visible = document.createTreeWalker(el, 4 /* text */)
    while (visible.nextNode()) {
      const text = visible.currentNode.textContent!.replace(/[\s\u00a0]+/g, ' ').trim()
      if (text && !isUsed(visible.currentNode)) {
        throw new Error(`Cannot store the form text "${text}" (${path} form ${idOf(el)})`)
      }
    }
    for (const input of el.querySelectorAll('input,select,textarea,button')) {
      if (isUsed(input)) continue
      throw new Error(`Form box left over: ${input.outerHTML.slice(0, 200)} (${path})`)
    }
    return { blockType: 'form', fields, submitLabel: words(button) || 'Submit' }
  }

  async function convertWidget(el: Element, background?: string): Promise<Block[]> {
    const id = idOf(el)
    const where = `${path} ${typeOf(el)} ${id}`

    switch (typeOf(el)) {
      case 'spacer':
        return []

      case 'heading': {
        const title = el.querySelector('.elementor-heading-title')
        if (!words(title)) return []
        if (title!.querySelector('a')) throw new Error(`Cannot store a linked heading (${where})`)
        const tag = /^h[1-6]$/.test(title!.localName) ? title!.localName : 'h2'
        const level = String(Math.min(3, Number(tag[1])))
        const live = pixels(styles.get(id, 'font-size', 'title'))
        const phone = pixels(styles.phone(id, 'font-size', 'title'))
        const usual = { h1: 56, h2: 44, h3: 38, h4: 32, h5: 28, h6: 20 }[tag]!
        return [
          {
            blockType: 'heading',
            text: lines(title),
            level,
            ...(phone && phone < (live || usual) * 0.8 && { smallOnPhone: true }),
            size: size((live || usual) / { 1: 56, 2: 44, 3: 28 }[level]!),
            font: font(el, 'title', 'heading'),
            colour: colour(el, 'title', background, '#533537'),
            align: align(el),
          },
        ]
      }

      case 'text-editor': {
        const container = el.querySelector('.elementor-widget-container') ?? el
        const live = pixels(styles.get(id, 'font-size')) || 16
        const phone = pixels(styles.phone(id, 'font-size'))
        const look = {
          size: size(live / 16),
          font: font(el, 'self', 'body'),
          colour: colour(el, 'self', background, '#7c5e60'),
          align: align(el),
          ...(phone && live >= 18 && phone < live * 0.8 && { smallOnPhone: true }),
          ...indent(el),
          // Lines with paragraphs in them have space between them.
          ...(container.querySelector('li > p') && { spacedList: true }),
        }
        const blocks: Block[] = []
        for (const piece of splitTables(container, where)) {
          if ('rows' in piece) {
            const rows = piece.rows.map((cells) => ({ cells: cells.join('\n') }))
            blocks.push({ blockType: 'table', rows })
          } else {
            const start = colouredStart(piece.html, document)
            const first = start && (await toRichText(start.start, where, isPost))
            if (start && first) {
              const shade = colourPreset(el, start.colour, background, '#7c5e60')
              blocks.push({ blockType: 'richText', content: first, ...look, colour: shade })
            }
            const content = await toRichText(start?.rest ?? piece.html, where, isPost)
            if (content) blocks.push({ blockType: 'richText', content, ...look })
          }
        }
        return blocks
      }

      case 'image': {
        const img = el.querySelector('img')
        if (!img) return []
        if (words(el)) throw new Error(`Cannot store a picture caption (${where})`)
        let link = el.querySelector('a')?.getAttribute('href')
        if (link && /^https?:/i.test(link) && !URL.canParse(link)) {
          warn(el, `picture link left out, it leads nowhere: ${link}`)
          link = null
        }
        return [
          {
            blockType: 'image',
            image: await pictureOf(img, img.getAttribute('alt') || describe(el), 1000),
            width: pictureWidth(el),
            ...(sides(styles.get(id, 'border-radius', 'image'))[0] > 90 && { shape: 'round' }),
            // A link to the picture itself only opens it larger.
            ...(link && !uploads(link) && { href: localHref(link) }),
          },
        ]
      }

      case 'button': {
        const link = el.querySelector('a')
        const label = words(link ?? el)
        const colour = styles.get(id, 'background-color', 'button')?.toLowerCase()
        const letters = pixels(styles.get(id, 'font-size', 'button'))
        const look = {
          ...(letters && letters <= 24 && { small: true }),
          ...(colour === '#fceeee' && { colour: 'blush' }),
          ...(el.classList.contains('elementor-align-justify') && { fullWidth: true }),
        }
        const address = link?.getAttribute('href') ?? ''
        if (
          !isRestricted(path, address) &&
          /^https:\/\/sugarcoatedbylisa\.ie\/wp-content\/uploads\/[^?#]+\.pdf$/i.test(address)
        ) {
          return [{ blockType: 'button', label, file: await file(address, label), ...look }]
        }
        if (isRestricted(path, address)) {
          warn(el, `file for buyers or members left out: ${label} (${address})`)
          return [{ blockType: 'button', label, ...look }]
        }
        const href = localHref(address)
        if (!href || href === '#') warn(el, 'button without a link will not show')
        return [{ blockType: 'button', label, href, ...look }]
      }

      case 'gallery':
        return [await gallery(el)]

      case 'image-box':
        return [{ blockType: 'features', items: [await featureBox(el)] }]

      case 'toggle':
      case 'accordion':
        return [await questions(el)]

      case 'testimonial-carousel':
        return [comments(el)]

      case 'icon':
        return [await iconBlock(el, where)]

      case 'icon-list':
        return [await iconList(el, background, where)]

      case 'html': {
        return [narrow(el, signUpForm(el, where))]
      }

      case 'shortcode':
        // Decided with the owner's plan: the events page shows its text, without the event list.
        if (el.querySelector('#ep-events-container')) {
          warn(el, 'the list of events is left out')
          return []
        }
        if (!el.querySelector('form')) throw new Error(`Unknown shortcode (${where})`)
        return formBlocks(el)

      case 'formidable':
        return formBlocks(el)

      default:
        throw new Error(`Unknown widget "${typeOf(el)}" (${path}, element ${id})`)
    }
  }

  /** Space at an element's own edge: its margin and padding, or the usual gap. */
  function edgeSpace(el: Element, side: 'top' | 'bottom') {
    const index = side === 'top' ? 0 : 2
    const id = idOf(el)
    const own = (name: 'margin' | 'padding') =>
      pixels(styles.get(id, `${name}-${side}`) ?? styles.get(id, `--${name}-${side}`)) ||
      sides(styles.get(id, name))[index]
    const wrap = el.querySelector(':scope > .elementor-container')
    const gap = /elementor-column-gap-(\w+)/.exec(wrap?.className ?? '')?.[1] ?? 'default'
    return (
      own('margin') +
      own('padding') +
      ({ no: 0, narrow: 5, default: 10, extended: 15, wide: 20, wider: 30 }[gap] ?? 10)
    )
  }

  /** Extra space above the first thing in an element. */
  function gapAbove(el: Element | undefined): number {
    if (!el) return 0
    if (isWidget(el)) return Math.max(0, sides(styles.get(idOf(el), 'margin', 'contents'))[0])
    return gapAbove(childrenOf(el)[0])
  }

  const spacerHeight = (el: Element | undefined) =>
    el && typeOf(el) === 'spacer' ? pixels(styles.get(idOf(el), '--spacer-size')) + 20 : 0

  /** Adds blocks to a column. Feature boxes that follow each other become one set. */
  function append(blocks: Block[], more: Block[]) {
    for (const block of more) {
      const last = blocks.at(-1)
      const plain = block.blockType === 'features' && block.style !== 'boxes'
      if (plain && last?.blockType === 'features' && last.style !== 'boxes') {
        ;(last.items as unknown[]).push(...(block.items as unknown[]))
      } else {
        blocks.push(block)
      }
    }
  }

  async function convertColumn(el: Element, width: string, background?: string): Promise<Column> {
    const column: Column = { width, blocks: [] }
    if (hiddenOn(el).phone) column.hideOnPhone = true
    let inside = background
    if (backgroundColour(el) === 'pink' && background !== 'pink') {
      column.box = 'pink'
      inside = 'pink'
    }

    // A picture put behind empty space is simply a picture.
    const behind = /url\(["']?([^"')]+)/.exec(styles.get(idOf(el), 'background-image') ?? '')?.[1]
    const kids = childrenOf(el)
    if (behind) {
      if (kids.some((kid) => typeOf(kid) !== 'spacer')) {
        throw new Error(`Cannot store contents on top of a picture (${path} column ${idOf(el)})`)
      }
      column.blocks.push({
        blockType: 'image',
        image: await image({
          sources: [{ url: behind, width: Infinity }],
          alt: describe(el),
          width: 1000,
        }),
        width: 'full',
      })
    }

    for (const kid of kids) {
      const hidden = hiddenOn(kid)
      if (hidden.computer) {
        warn(kid, 'left out: hidden on computers')
      } else if (isWidget(kid)) {
        if (hidden.phone) warn(kid, 'hidden on phones on the live site, shown here')
        const converted = await convertWidget(kid, inside)
        const last = column.blocks.at(-1)
        const pulledUp = sides(styles.get(idOf(kid), 'margin', 'contents'))[0] < -100
        if (pulledUp && last?.blockType === 'image' && converted[0]?.blockType === 'image') {
          last.behind = converted[0].image
        } else {
          append(column.blocks, converted)
        }
      } else {
        for (const row of await convertRow(kid, inside)) {
          if (row.columns.length > 1) warn(kid, 'columns inside a column put one under another')
          for (const inner of row.columns) append(column.blocks, inner.blocks)
        }
      }
    }
    return column
  }

  /** How many columns a grid has, or nothing for other containers. */
  function gridOf(el: Element) {
    if (styles.get(idOf(el), '--display') !== 'grid') return undefined
    const columns = styles.get(idOf(el), '--e-con-grid-template-columns')
    return Number(/^repeat\((\d+), ?1fr\)$/.exec(columns ?? '')?.[1] ?? 3)
  }

  /** The columns of a section or container, or nothing when it is one column. */
  function columnsOf(el: Element): Element[] {
    const kids = childrenOf(el)
    if (kindOf(el) === 'section') return kids
    const across = gridOf(el)
    if (across === 1) return [el]
    if (across) {
      const shown = kids.filter((kid) => !hiddenOn(kid).computer)
      if (shown.length > across) throw new Error(`Grid of several lines (${path} ${idOf(el)})`)
      return shown.length ? shown : [el]
    }
    const direction = styles.get(idOf(el), '--flex-direction') ?? 'column'
    return direction.startsWith('row') && kids.length > 1 ? kids : [el]
  }

  function widthOf(el: Element, count: number) {
    const named = /elementor-col-(\d+)/.exec(el.className)?.[1]
    const styled = styles.get(idOf(el), 'width') ?? styles.get(idOf(el), '--width')
    const share = styled?.endsWith('%') ? parseFloat(styled) : Number(named) || 100 / count
    return closest(share, columnWidths)
  }

  /** One section of the live page. Several rows when it has sections of its own inside. */
  async function convertRow(el: Element, outer?: string): Promise<Row[]> {
    if (hiddenOn(el).computer) {
      warn(el, 'left out: hidden on computers')
      return []
    }
    const own = backgroundColour(el)
    const background = own ?? outer
    const columns = columnsOf(el).filter((column) => {
      if (hiddenOn(column).computer) warn(column, 'left out: hidden on computers')
      return !hiddenOn(column).computer
    })
    const base: Omit<Row, 'columns'> = {
      above: edgeSpace(el, 'top'),
      below: edgeSpace(el, 'bottom'),
      ...(own && { background: own }),
    }
    const gap = el.querySelector(':scope > .elementor-container.elementor-column-gap-wider')
    const most = pixels(styles.get(idOf(el), 'max-width', 'inner'))
    if (most && most <= 1000) base.width = 'narrow'
    else if (!gap || most > 1140) base.width = 'wide'

    const picture = /url\(["']?([^"')]+)/.exec(styles.get(idOf(el), 'background-image') ?? '')?.[1]
    if (picture) {
      base.background = 'image'
      base.backgroundImage = await image({
        sources: [{ url: picture, width: Infinity }],
        alt: describe(el),
        width: 1600,
      })
    }

    if (picture && styles.get(idOf(el), 'background-size') === 'contain') {
      base.backgroundFit = 'whole'
    }
    const edge = settingsOf(el).shape_divider_top
    if (edge === 'zigzag' || edge === 'clouds') base.edge = edge
    else if (edge) warn(el, `no preset for the edge ${edge}`)

    const finish = (rows: Row[]) => {
      if (hiddenOn(el).phone) {
        for (const row of rows) for (const column of row.columns) column.hideOnPhone = true
      }
      return rows
    }

    // A row of boxes with a picture, title and text is one set of feature boxes.
    if (
      columns.length > 1 &&
      columns.every((column) => {
        const kids = childrenOf(column)
        return kids.length === 1 && typeOf(kids[0]) === 'image-box'
      })
    ) {
      const boxes = columns.every((column) => backgroundColour(column) === 'pink')
      const items = []
      for (const column of columns) items.push(await featureBox(childrenOf(column)[0]))
      const block = { blockType: 'features', ...(boxes && { style: 'boxes' }), items }
      return finish([{ ...base, columns: [{ width: 'full', blocks: [block] }] }])
    }

    const kids = columns.length === 1 ? childrenOf(columns[0]) : []
    if (kids.some((kid) => kid.querySelector('.edd_downloads_list'))) {
      const rows: Row[] = []
      for (const kid of kids) {
        if (!isWidget(kid))
          throw new Error(`Cannot store columns beside a shop (${path} ${idOf(kid)})`)
        if (kid.querySelector('.edd_downloads_list')) rows.push(await shopRow(kid, base))
        else {
          const blocks = await convertWidget(kid, background)
          rows.push({ ...base, columns: [{ width: 'full', blocks }] })
        }
      }
      return finish(rows)
    }
    if (kids.length > 1 && kids.length <= 4 && kids.every((kid) => typeOf(kid) === 'icon-box')) {
      const boxes = []
      for (const kid of kids) boxes.push(await iconBox(kid, widthOf(kid, kids.length), background))
      delete base.width
      return finish([{ ...base, align: 'top', columns: boxes }])
    }

    if (columns.length > 4) {
      throw new Error(`More than four columns (${path} ${kindOf(el)} ${idOf(el)})`)
    }

    if (columns.length === 1 && childrenOf(columns[0]).some((kid) => !isWidget(kid))) {
      return finish(await convertNested(columns[0], base, background))
    }

    const converted: Column[] = []
    for (const column of columns) {
      const across = gridOf(el)
      const width = across
        ? closest(100 / across, columnWidths)
        : columns.length === 1
          ? 'full'
          : widthOf(column, columns.length)
      converted.push(
        isWidget(column)
          ? { width, blocks: await convertWidget(column, background) }
          : await convertColumn(column, width, column === el ? own : background),
      )
    }
    if (columns.length === 1) {
      if (styles.get(idOf(el), 'box-shadow') && !own) converted[0].box = 'white'
      base.above += spacerHeight(kids[0])
      if (kids.length > 1) base.below += spacerHeight(kids.at(-1))
    }
    if (columns.length > 1) {
      const middle = styles.get(idOf(el), 'align-content', 'columns') === 'center'
      const items = styles.get(idOf(el), '--align-items')
      if (kindOf(el) === 'section' ? !middle : items !== 'center') base.align = 'top'
      if (el.classList.contains('elementor-reverse-mobile')) base.reverseOnPhone = true
    }
    return finish([{ ...base, columns: converted }])
  }

  /** Sections inside a section: joined into one row where they are all one column wide. */
  async function convertNested(column: Element, base: Omit<Row, 'columns'>, background?: string) {
    const rows: Row[] = []
    const pushTo = (blocks: Block[], box?: Box, gap = 0) => {
      const last = rows.at(-1)
      const joins = last?.columns.length === 1 && !last.columns[0].box && !box && gap <= 60
      if (joins) {
        append(last.columns[0].blocks, blocks)
      } else {
        rows.push({
          ...base,
          above: rows.length ? Math.max(gap, 10) : base.above + gap,
          columns: [{ width: 'full', ...(box && { box }), blocks }],
        })
      }
    }
    for (const kid of childrenOf(column)) {
      if (isWidget(kid)) {
        if (hiddenOn(kid).computer) warn(kid, 'left out: hidden on computers')
        else pushTo(await convertWidget(kid, background), undefined, gapAbove(kid))
        continue
      }
      for (const row of await convertRow(kid, background)) {
        const [only] = row.columns
        if (row.columns.length === 1 && !row.background && !only.hideOnPhone) {
          const gap = Math.max(row.above, gapAbove(childrenOf(kid)[0]))
          if (only.blocks.length) pushTo(only.blocks, only.box, gap)
        } else {
          rows.push({
            ...row,
            background: row.background ?? base.background,
            width: base.width,
            above: rows.length ? row.above : row.above + base.above,
          })
        }
      }
    }
    if (rows[0] && base.edge) rows[0].edge = base.edge
    for (const row of rows.slice(1)) delete row.edge
    for (const row of rows.slice(0, -1)) row.below = Math.min(row.below, 10)
    return rows
  }

  function sentenceCase(text: string) {
    return text.charAt(0).toUpperCase() + text.slice(1)
  }

  /** The live summary is cut off after so many letters; say so rather than stop mid-sentence. */
  function summary() {
    const text = document
      .querySelector('meta[name=description]')
      ?.getAttribute('content')
      ?.replace(/[\s\u00a0]+/g, ' ')
      .trim()
    if (!text) return undefined
    return /[.!?…]$/.test(text) ? text : `${text}…`
  }

  function finishRows(all: Row[]) {
    const rows: Row[] = []
    let carried = 0
    for (const row of all) {
      // A section with nothing in it is only space.
      if (!row.background && row.columns.every((column) => !column.blocks.length)) {
        carried += row.above
        continue
      }
      row.above += carried
      carried = 0
      const last = rows.at(-1)
      const joins =
        last &&
        [last, row].every((r) => !r.background && r.columns.length === 1) &&
        !last.columns[0].box &&
        !row.columns[0].box &&
        !last.columns[0].hideOnPhone === !row.columns[0].hideOnPhone &&
        last.width === row.width &&
        last.below + row.above <= 30
      if (joins) {
        append(last.columns[0].blocks, row.columns[0].blocks)
        last.below = row.below
      } else {
        rows.push(row)
      }
    }
    return rows.map(({ above, below, ...row }) => {
      const [top, bottom] = [above > 60, below > 60]
      const spacing =
        above < 8 && below < 8
          ? 'none'
          : top && bottom
            ? 'large'
            : top
              ? 'largeAbove'
              : bottom
                ? 'largeBelow'
                : 'normal'
      return { ...row, spacing }
    })
  }

  /** What a visitor sees instead of a page that is only for members. */
  async function membersNotice(): Promise<Row[]> {
    const content = document.querySelector('.page-content')
    const notice = content?.querySelector('.pmpro_content_message')
    const [text, action] = notice?.querySelectorAll('.pmpro_card_content p') ?? []
    const title = words(notice?.querySelector('.pmpro_card_title'))
    const button = action?.querySelector('a')
    const login = notice?.querySelector('.pmpro_card_actions')
    const all = [title, words(text), words(button), words(login)]
    if (words(content).replace(/\s/g, '') !== all.join('').replace(/\s/g, '')) {
      throw new Error(`Cannot store the text "${words(content).slice(0, 80)}" (${path})`)
    }
    if (!notice) return []
    const blocks: Block[] = [
      { blockType: 'heading', text: title, level: '3', size: 'small', font: 'heading' },
      { blockType: 'richText', content: await toRichText(text.outerHTML, path) },
      {
        blockType: 'button',
        label: words(button),
        href: localHref(button?.getAttribute('href')),
        align: 'left',
        small: true,
      },
    ]
    const more = [
      { blockType: 'richText', content: await toRichText(`<p>${login!.innerHTML}</p>`, path) },
    ]
    const space = { width: 'wide' as const, above: 20, below: 20 }
    return [
      { ...space, columns: [{ width: 'full', blocks }] },
      { ...space, background: 'grey', columns: [{ width: 'full', blocks: more }] },
    ]
  }

  async function page() {
    const root = document.querySelector(
      '[data-elementor-type="wp-page"],[data-elementor-type="wp-post"]',
    )
    const rows: Row[] = []
    // Most pages have their title above them, put there by the theme.
    const title = document.querySelector('.page-header .entry-title')
    if (words(title)) {
      const text = lines(title)
      const heading = { blockType: 'heading', text, level: '1', size: 'normal', font: 'heading' }
      const blocks = [{ ...heading, colour: 'default', align: 'left' }]
      rows.push({ width: 'wide', above: 10, below: 10, columns: [{ width: 'full', blocks }] })
    }
    for (const el of root ? childrenOf(root) : []) rows.push(...(await convertRow(el)))
    if (!root) rows.push(...(await membersNotice()))
    const finished = finishRows(rows)
    if (!finished.length) throw new Error(`No content found on ${path}`)
    return {
      slug: path,
      title: sentenceCase(pageTitle),
      description: summary(),
      // Some pages for one event have their own banner instead of the site's.
      ...(document.body.classList.contains('elementor-template-canvas') && { plainPage: true }),
      rows: finished,
    }
  }

  /** Whether a post has pictures or text side by side, or buttons, which text cannot hold. */
  function needsLayout(root: Element) {
    const shown = (el: Element | null): boolean =>
      !el || (!hiddenOn(el).computer && shown(el.parentElement))
    return [...root.querySelectorAll('[data-element_type]')].filter(shown).some((el) => {
      if (isWidget(el)) return typeOf(el) === 'button'
      return columnsOf(el).filter((column) => !hiddenOn(column).computer).length > 1
    })
  }

  /** What the live list of posts shows for this one. */
  function card() {
    if (!listing) return {}
    const list = new JSDOM(listing).window.document
    const link = [...list.querySelectorAll('.elementor-post__title a')].find(
      (a) => a.getAttribute('href') === `${site}/${path}/`,
    )
    const article = link?.closest('article')
    if (!article) throw new Error(`${path} is not in the list of posts, so its author is unknown`)
    return {
      excerpt: words(article.querySelector('.elementor-post__excerpt')) || undefined,
      author: words(article.querySelector('.elementor-post-author')) || undefined,
    }
  }

  /** The text and headings of a post one after another, or its layout when it has one. */
  async function post() {
    const property = (name: string) =>
      document.querySelector(`meta[property="${name}"]`)?.getAttribute('content') ?? undefined
    const root = document.querySelector('[data-elementor-type="wp-post"]')
    if (!root) throw new Error(`No text found on ${path}`)

    let content: { rows: ReturnType<typeof finishRows> } | { body: unknown; spacedList?: boolean }
    if (needsLayout(root)) {
      const rows: Row[] = []
      for (const el of childrenOf(root)) rows.push(...(await convertRow(el)))
      content = { rows: finishRows(rows) }
    } else {
      const children: unknown[] = []
      let body: Awaited<ReturnType<typeof toRichText>>
      for (const el of root.querySelectorAll('[data-element_type="widget"]')) {
        if (hiddenOn(el).computer || typeOf(el) === 'spacer') continue
        const where = `${path} ${typeOf(el)} ${idOf(el)}`
        if (typeOf(el) !== 'text-editor' && typeOf(el) !== 'heading') {
          throw new Error(`Cannot store a "${typeOf(el)}" in a post (${where})`)
        }
        const part = await toRichText(
          el.querySelector('.elementor-widget-container')?.innerHTML ?? el.innerHTML,
          where,
          true,
        )
        body ??= part
        children.push(...(part?.root.children ?? []))
      }
      if (!body) throw new Error(`No text found on ${path}`)
      content = {
        body: { ...body, root: { ...body.root, children } },
        // Lines with paragraphs in them have space between them.
        ...(root.querySelector('li > p') && { spacedList: true }),
      }
    }

    const date = property('article:published_time')
    if (!date) throw new Error(`No date found on ${path}`)
    const main = property('og:image')
    // The live site names this picture when a post has none of its own.
    const own = main && !main.endsWith('/homeimage.jpg') && !isThirdParty(main) ? main : undefined
    const { excerpt, author } = card()
    return {
      slug: path,
      title: words(document.querySelector('h1.entry-title')) || pageTitle,
      date: new Date(date).toISOString(),
      category: path.split('/')[0],
      author,
      ...(own && {
        image: await image({
          sources: [{ url: own, width: Infinity }],
          alt: property('og:image:alt') || pageTitle,
          width: 1000,
        }),
      }),
      excerpt: excerpt ?? summary(),
      description: summary(),
      ...content,
    }
  }

  /** Where the live shop shows this product, counted from 1. */
  function shopPosition() {
    if (!listing) return undefined
    const list = new JSDOM(listing).window.document
    const all = [...list.querySelectorAll('ul.products li.product a.woocommerce-LoopProduct-link')]
    const at = all.findIndex((a) => a.getAttribute('href') === `${site}/${path}/`)
    if (at < 0) throw new Error(`${path} is not in the shop, so its place is unknown`)
    return at + 1
  }

  async function product() {
    const root = document.querySelector('div.product')
    const name = words(root?.querySelector('h1.product_title'))
    if (!root || !name) throw new Error(`No product found on ${path}`)

    const images: SeedImage[] = []
    for (const el of root.querySelectorAll('.woocommerce-product-gallery__image')) {
      const img = el.querySelector('img')
      if (!img) continue
      const src = img.getAttribute('src') ?? ''
      if (isThirdParty(src)) {
        console.warn(`  ${path}: someone else's picture left out: ${src}`)
        continue
      }
      const stored = await pictureOf(img, img.getAttribute('alt') || name, 800)
      // The live site can show its main picture twice.
      if (!images.some(({ file }) => file === stored.file)) images.push(stored)
    }

    const categories = [...root.classList]
      .filter((c) => c.startsWith('product_cat-'))
      .map((c) => c.replace('product_cat-', ''))
    const unknown = categories.find((c) => !liveSections.includes(c))
    if (unknown) throw new Error(`No shop section "${unknown}" (${path})`)

    // The price is shown as words: the price field would add a Buy button.
    const money = root.querySelector('.summary .price')
    if (money?.querySelector('del')) throw new Error(`Cannot store a sale price (${path})`)
    money?.querySelectorAll('.screen-reader-text').forEach((node) => node.remove())
    const price = words(money)

    const short = root.querySelector('.woocommerce-product-details__short-description')
    const asked = orderDetails(root.querySelector('form.cart'), path)
    nothingLeft(
      root.querySelector('.summary'),
      path,
      '.product_title,.woocommerce-product-rating,.price,form.cart,.product_meta',
      '.woocommerce-product-details__short-description',
    )
    // Typed blank lines and lists without lines are not content.
    root.querySelectorAll('p,ul').forEach((node) => words(node) || node.remove())
    const details = `${price && `<p>${price}</p>`}${short?.innerHTML ?? ''}${asked}`
    return {
      slug: path.replace(/^product\//, ''),
      name,
      position: shopPosition(),
      categories,
      image: images[0],
      ...(images.length > 1 && { gallery: images.slice(1).map((image) => ({ image })) }),
      details: await toRichText(details, path),
      moreDetails: await toRichText(productTabs(root, asked, path), path),
    }
  }

  const [first] = path.split('/')
  if (first === 'product') return { collection: 'products' as const, data: await product() }
  if (isPost) {
    return { collection: 'posts' as const, data: await post() }
  }
  return { collection: 'pages' as const, data: await page() }
}
