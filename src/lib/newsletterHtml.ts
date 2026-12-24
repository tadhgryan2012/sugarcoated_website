import type { Media, Newsletter } from '@/payload-types'

import { parseCrop, pictureRows, shownRatio } from './crop'
import type { ComingEvent } from './events'
import { linkHref, safeHref } from './links'
import { showDay } from './orders'
import { signed } from './signed'

/*
 * A newsletter as an email. Email programs only understand old-fashioned pages: tables, styles
 * on each thing, and no fonts of our own. The page editor imitates how this looks.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Node = Record<string, any>
type Row = NonNullable<Newsletter['rows']>[number]
type Column = Row['columns'][number]
type Block = NonNullable<Column['blocks']>[number]
type Of<T extends Block['blockType']> = Extract<Block, { blockType: T }>

/** Where the way to stop goes, which differs for each person. */
export const stopHere = '%%stop-address%%'
/** Where the picture goes that tells it was opened. */
export const seenHere = '%%seen%%'

const wide = 640
const edge = 24
const between = 20
const body = 'Arial, Helvetica, sans-serif'
const heading = 'Georgia, Times, serif'

const backgrounds: Record<string, string> = {
  blush: '#fceeee',
  pink: '#d6acae',
  plum: '#794054',
  grey: '#e6e6e6',
  silver: '#cfcfcf',
}
const colours: Record<string, string> = {
  pink: '#d6acae',
  rose: '#bf778f',
  plum: '#794054',
  white: '#ffffff',
  dark: '#1a1a1a',
  gold: '#eec466',
}
const scales: Record<string, number> = { small: 0.875, normal: 1, large: 1.25, xlarge: 1.6 }
const parts: Record<string, number> = {
  quarter: 3,
  third: 4,
  half: 6,
  twoThirds: 8,
  threeQuarters: 9,
  full: 12,
}
const pictureWidths: Record<string, number> = {
  icon: 60,
  tiny: 120,
  small: 200,
  thumb: 300,
  medium: 400,
}
const gaps: Record<string, number> = { none: 0, small: 10, medium: 24, large: 48 }
const shapes: Record<string, number> = { square: 1, round: 1, tall: 9 / 16, wide: 4 / 3 }

const escape = (text: unknown) =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const table = (inside: string, more = '') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${more}>${inside}</table>`

/** What words are drawn on, which decides their usual colours. */
type On = { text: string; heading: string }
const onLight: On = { text: '#7c5e60', heading: '#533537' }
const onDark: On = { text: '#fceeee', heading: '#fceeee' }

export function newsletterEmail(
  newsletter: Pick<Newsletter, 'title' | 'rows'>,
  { site, events = [], address }: { site: string; events?: ComingEvent[]; address?: string | null },
) {
  const full = (href?: string | null) => {
    const safe = safeHref(href)
    if (!safe || /^[a-z][a-z0-9+.-]*:/i.test(safe)) return safe
    return safe.startsWith('//') ? `https:${safe}` : `${site}/${safe.replace(/^\/+/, '')}`
  }
  const media = (value: number | Media | null | undefined) =>
    value && typeof value === 'object' && value.url ? value : null

  /* Words */

  const inline = (node: Node): string => {
    if (node.type === 'linebreak') return '<br>'
    if (node.type === 'text') {
      const format = node.format ?? 0
      return (['strong', 'em', 's', 'u'] as const).reduceRight(
        (html, tag, i) => (format & (1 << i) ? `<${tag}>${html}</${tag}>` : html),
        escape(node.text),
      )
    }
    const inside = (node.children ?? []).map(inline).join('')
    if (node.type !== 'link' && node.type !== 'autolink') return inside
    const href = full(linkHref(node.fields ?? {}))
    return href
      ? `<a href="${escape(href)}" style="color:inherit;text-decoration:underline">${inside}</a>`
      : inside
  }

  const words = (block: Of<'richText'>, on: On) => {
    const nodes: Node[] = (block.content as any)?.root?.children ?? []
    if (!nodes.some((node) => node.children?.length)) return ''
    const scale = scales[block.size ?? ''] ?? 1
    const lettering = block.font === 'heading' || block.font === 'card'
    const chosen = colours[block.colour ?? '']
    const align = ['center', 'right'].includes(block.align ?? '') ? block.align : 'left'
    const style = (size: number, title: boolean, below = 14, plain = false) =>
      [
        `margin:0 0 ${below}px`,
        `font-family:${title && !plain ? heading : body}`,
        `font-size:${Math.round(size * scale)}px`,
        `line-height:${title ? 1.25 : 1.6}`,
        `font-weight:${title ? 'normal' : 'inherit'}`,
        `color:${chosen ?? (title ? on.heading : on.text)}`,
        `text-align:${align}`,
      ].join(';')

    if (block.level && !nodes.some((node) => node.type === 'list')) {
      const size = { '1': 34, '2': 28, '3': 21 }[block.level] ?? 28
      const inside = nodes.map((node) => (node.children ?? []).map(inline).join('')).join('<br>')
      return `<h${block.level} style="${style(size, true, 0, !lettering)}">${inside}</h${block.level}>`
    }
    const list = (node: Node): string => {
      const tag = node.listType === 'number' ? 'ol' : 'ul'
      const items = (node.children ?? []).map((item: Node) => {
        const [lists, text] = [true, false].map((want) =>
          (item.children ?? []).filter((child: Node) => (child.type === 'list') === want),
        )
        const own = text.map(inline).join('') + lists.map(list).join('')
        return `<li style="margin:0 0 6px${text.length ? '' : ';list-style:none'}">${own}</li>`
      })
      return `<${tag} style="${style(16, false)};padding-left:24px">${items.join('')}</${tag}>`
    }
    return nodes
      .map((node, i) => {
        if (node.type === 'list') return list(node)
        const title = node.type === 'heading'
        const size = title ? (node.tag === 'h2' ? 28 : 21) : lettering ? 21 : 16
        const inside = (node.children ?? []).map(inline).join('') || '&nbsp;'
        const tag = title ? node.tag : 'p'
        const below = i === nodes.length - 1 ? 0 : 14
        return `<${tag} style="${style(size, title || lettering, below)}">${inside}</${tag}>`
      })
      .join('')
  }

  /* Pictures: trimmed and made the right size by the site, as email programs cannot. */

  type Shown = NonNullable<Of<'gallery'>['images']>[number]
  const picture = (item: Shown, width: number, frame?: number, round?: boolean) => {
    const file = media(item.image)!
    const ratio = frame ?? shownRatio(file.width || 800, file.height || 600, item.crop)
    const px = Math.max(1, Math.round(width))
    const address = `${site}/api/newsletter/picture?${signed({
      id: file.id,
      // Twice as fine, for sharp screens.
      width: px * 2,
      ...(parseCrop(item.crop) && { crop: item.crop! }),
      ...(frame && { ratio: Math.round(frame * 1000) }),
    })}`
    const style = `display:block;width:100%;max-width:${px}px;height:auto;border:0${round ? ';border-radius:50%' : ''}`
    const img = `<img src="${escape(address)}" width="${px}" height="${Math.round(px / ratio)}" alt="${escape(file.alt)}" style="${style}">`
    const href = full(item.href)
    return href ? `<a href="${escape(href)}">${img}</a>` : img
  }

  const gallery = (block: Of<'gallery'>, width: number, on: On) => {
    const items = (block.images ?? []).filter(({ image }) => media(image))
    if (!items.length) return ''
    const frame = shapes[block.shape ?? '']
    const round = block.shape === 'round'
    const caption = ({ caption }: Shown) =>
      caption
        ? `<p style="margin:6px 0 0;font:14px/1.4 ${body};color:${on.text};text-align:center">${escape(caption)}</p>`
        : ''
    if (items.length === 1) {
      const natural = media(items[0].image)!.width || width
      const size = Math.min(pictureWidths[block.width ?? ''] ?? width, width, natural)
      const place = block.align === 'left' ? 'left' : 'center'
      const one = picture(items[0], size, frame, round) + caption(items[0])
      return table(
        `<tr><td align="${place}"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${Math.round(size)}px"><tr><td>${one}</td></tr></table></td></tr>`,
      )
    }
    const space = Math.min(gaps[block.gap ?? ''] ?? gaps.small, 24)
    const ratios = items.map(({ image, crop }) => {
      const { width: w, height: h } = media(image)!
      return frame ?? shownRatio(w || 800, h || 600, crop)
    })
    return pictureRows(
      ratios.map((ratio) => Math.max(ratio, 0.8)),
      Math.max(1.4, width / 230),
    )
      .map((row, r) => {
        const sum = row.reduce((total, i) => total + ratios[i], 0)
        const room = width - space * (row.length - 1)
        // Few pictures that are tall do not grow to fill the whole width.
        const used = Math.min(room, sum * 420)
        const cells = row.map((i, at) => {
          const px = (used * ratios[i]) / sum
          return `${at && space ? `<td width="${space}" style="font-size:0">&nbsp;</td>` : ''}<td valign="top" width="${Math.round(px)}">${picture(items[i], px, frame, round)}${caption(items[i])}</td>`
        })
        return `${r && space ? `<div style="height:${space}px;line-height:${space}px;font-size:0">&nbsp;</div>` : ''}<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr>${cells.join('')}</tr></table>`
      })
      .join('')
  }

  const press = (
    label: string,
    href: string,
    { blush, whole, small }: { blush?: boolean; whole?: boolean; small?: boolean } = {},
  ) =>
    `<a href="${escape(href)}" style="display:${whole ? 'block' : 'inline-block'};padding:${small ? '10px 18px' : '14px 26px'};background:${blush ? '#fceeee' : '#d6acae'};color:${blush ? '#794054' : '#ffffff'};font-family:${heading};font-size:${small ? 16 : 20}px;line-height:1.3;text-align:center;text-decoration:none">${escape(label)}</a>`

  const linkOf = ({ file, href }: Of<'button'>) => full(media(file)?.url ?? href)

  const button = (block: Of<'button'>) => {
    const href = linkOf(block)
    if (!block.label || !href) return ''
    const look = {
      blush: block.colour === 'blush',
      whole: Boolean(block.fullWidth),
      small: Boolean(block.small),
    }
    return `<div style="text-align:${block.align === 'left' ? 'left' : 'center'}">${press(block.label, href, look)}</div>`
  }

  const coming = ({ most }: Of<'events'>) => (Number(most) ? events.slice(0, Number(most)) : events)
  const aboutEvent = (event: ComingEvent) =>
    [
      showDay(event.date, { weekday: 'long', month: 'long' }),
      event.time,
      event.place,
      event.price,
      event.room,
    ].filter(Boolean)

  const dates = (block: Of<'events'>, on: On) =>
    coming(block)
      .map((event) =>
        table(
          `<tr><td style="padding:14px 12px 14px 0;font:15px/1.5 ${body};color:${on.text}"><strong style="font:19px/1.3 ${heading};color:${on.heading}">${escape(event.name)}</strong><br>${aboutEvent(event).map(escape).join(' &middot; ')}</td><td align="right" width="100">${press(event.button, full(event.href)!, { small: true })}</td></tr>`,
          ' style="border-bottom:1px solid #f0dfe0"',
        ),
      )
      .join('')

  /* Laying it out */

  const draw = (block: Block, width: number, on: On): string => {
    switch (block.blockType) {
      case 'richText':
        return words(block, on)
      case 'gallery':
        return gallery(block, width, on)
      case 'button':
        return button(block)
      case 'events':
        return dates(block, on)
      // The rest needs a website to work.
      default:
        return ''
    }
  }

  const column = (of: Column, width: number, on: On) => {
    const box = ['pink', 'white', 'card'].includes(of.box ?? '') ? of.box : null
    const padding = box ? 20 : 0
    const inside = box === 'pink' ? onDark : box ? onLight : on
    const drawn = (of.blocks ?? [])
      .map((block) => draw(block, width - padding * 2 - (box ? 2 : 0), inside))
      .filter(Boolean)
      .map(
        (html, i, all) => `<div style="margin:0 0 ${i < all.length - 1 ? 18 : 0}px">${html}</div>`,
      )
      .join('')
    if (!box) return drawn
    const colour = box === 'pink' ? backgrounds.pink : '#ffffff'
    return table(
      `<tr><td bgcolor="${colour}" style="padding:${padding}px;background:${colour};border:1px solid ${box === 'pink' ? '#ffffff' : '#ecdcdd'}">${drawn}</td></tr>`,
    )
  }

  const space = { normal: [26, 26], none: [0, 0], large: [56, 56] } as Record<string, number[]>
  space.largeAbove = [56, 26]
  space.largeBelow = [26, 56]

  const row = (of: Row) => {
    const columns = of.columns ?? []
    const colour = backgrounds[of.background ?? ''] ?? '#ffffff'
    const on = ['pink', 'plum'].includes(of.background ?? '') ? onDark : onLight
    const [above, below] = space[of.spacing ?? ''] ?? space.normal
    const room = wide - edge * 2 - between * (columns.length - 1)
    // Shares that do not add up to a whole row are still spread over all of it.
    const sum = columns.reduce((total, { width }) => total + (parts[width ?? ''] ?? 12), 0)
    const cells = columns.map((each, i) => {
      const px = Math.floor((room * (parts[each.width ?? ''] ?? 12)) / sum)
      const gap = i
        ? `<td class="gap" width="${between}" style="font-size:0;line-height:${between}px">&nbsp;</td>`
        : ''
      return `${gap}<td class="column" width="${px}" valign="middle">${column(each, px, on)}</td>`
    })
    return `<tr><td class="row" bgcolor="${colour}" style="padding:${above}px ${edge}px ${below}px;background:${colour}">${table(`<tr>${cells.join('')}</tr>`)}</td></tr>`
  }

  const small = `margin:0 0 6px;font:13px/1.5 ${body};color:#fceeee;text-align:center`
  const why =
    'You get this because you signed up for news from Sugarcoated by Lisa. We can see whether it was opened.'
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${escape(newsletter.title)}</title>
<style>@media (max-width:600px){.column,.gap{display:block!important;width:100%!important}.column img{max-width:100%!important}}</style></head>
<body style="margin:0;padding:0;background:#f6eeee">${table(
    `<tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:${wide}px;background:#ffffff">
<tr><td align="center" bgcolor="#d6acae" style="padding:22px;background:#d6acae"><a href="${escape(site)}" style="color:#ffffff;font:26px/1.2 ${heading};text-decoration:none"><img src="${escape(site)}/logo.png" width="280" alt="Sugarcoated by Lisa" style="display:block;width:280px;max-width:100%;height:auto;border:0"></a></td></tr>
${(newsletter.rows ?? []).map(row).join('\n')}
<tr><td bgcolor="#794054" style="padding:22px ${edge}px;background:#794054"><p style="${small}">Sugarcoated by Lisa${address ? `, ${escape(address)}` : ''}</p><p style="${small}">${why}</p><p style="${small}"><a href="${stopHere}" style="color:#ffffff">Stop these emails</a></p></td></tr>
</table></td></tr>`,
  )}${seenHere}</body></html>`

  /* The same without any looks, for whoever reads it that way */

  const plainNode = (node: Node): string => {
    if (node.type === 'text') return node.text ?? ''
    if (node.type === 'linebreak') return '\n'
    if (node.type === 'list') {
      return (node.children ?? []).map((item: Node) => `- ${plainNode(item)}`).join('\n')
    }
    const inside = (node.children ?? []).map(plainNode).join('')
    const href =
      node.type === 'link' || node.type === 'autolink' ? full(linkHref(node.fields ?? {})) : null
    return href && href !== inside ? `${inside} (${href})` : inside
  }
  const plain = (block: Block): string => {
    if (block.blockType === 'richText') {
      const nodes: Node[] = (block.content as any)?.root?.children ?? []
      return nodes.map(plainNode).join('\n\n')
    }
    if (block.blockType === 'button') {
      const href = linkOf(block)
      return block.label && href ? `${block.label}: ${href}` : ''
    }
    if (block.blockType === 'events') {
      return coming(block)
        .map((e) => `${e.name}\n${aboutEvent(e).join(', ')}\n${full(e.href)}`)
        .join('\n\n')
    }
    if (block.blockType === 'gallery') {
      return (block.images ?? []).map(({ caption }) => caption ?? '').join('\n')
    }
    return ''
  }
  const text = [
    ...(newsletter.rows ?? []).flatMap((each) =>
      (each.columns ?? []).flatMap(({ blocks }) => (blocks ?? []).map(plain)),
    ),
    `--\n${why}\nStop these emails: ${stopHere}`,
  ]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n')

  // Whether anything was written at all.
  const empty = !(newsletter.rows ?? []).some((each) =>
    each.columns?.some((of) => of.blocks?.some((block) => draw(block, wide, onLight))),
  )
  return { html, text, empty }
}
