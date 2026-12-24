/*
 * Rebuilds content that used blocks the site no longer has (feature cards, customer comments,
 * tables and carousels) out of rows, columns, text, pictures and buttons, all of which can be
 * made in the editor. It is used once on a database made before they were removed.
 */

// Content as Payload holds it, or as the seed files write it.
type Values = Record<string, any>

export const retiredBlocks = ['features', 'testimonials', 'table', 'carousel']

/** A single picture is Pictures now, unless it has another behind it, which only it can. */
const single = (block: Values) => block.blockType === 'image' && !block.behind

/** A heading is Text in a heading style now. */
const retired = (block: Values) =>
  retiredBlocks.includes(block.blockType) || block.blockType === 'heading' || single(block)

/** Three or more columns of writing that were lined up by their tops, which boxes now do. */
const cardsByTop = (row: Values) =>
  row.align === 'top' &&
  row.columns?.length >= 3 &&
  row.columns.every(
    (column: Values) =>
      (column.box ?? 'none') === 'none' &&
      column.blocks?.some((block: Values) => ['heading', 'richText'].includes(block.blockType)),
  )

export const needsUpgrade = (rows: Values[] | null | undefined) =>
  Boolean(
    rows?.some(
      (row) =>
        cardsByTop(row) || row.columns?.some((column: Values) => column.blocks?.some(retired)),
    ),
  )

/**
 * Words as the rich text editor keeps them. A new line stays a new line, and an empty one
 * starts a paragraph unless the words are all one heading.
 */
function lexical(words: string, whole = false) {
  const base = { direction: 'ltr', format: '', indent: 0, version: 1 }
  return {
    root: {
      ...base,
      type: 'root',
      children: (whole ? [words] : words.split(/\n{2,}/)).map((paragraph) => ({
        ...base,
        type: 'paragraph',
        textFormat: 0,
        children: paragraph.split('\n').flatMap((line, i) => [
          ...(i ? [{ type: 'linebreak', version: 1 }] : []),
          {
            type: 'text',
            text: line,
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            version: 1,
          },
        ]),
      })),
    },
  }
}

const words = (value: string | null | undefined, look: Values = {}) =>
  value?.trim() ? [{ blockType: 'richText', content: lexical(value.trim()), ...look }] : []

const centred = { align: 'center' }
const title = { level: '3', font: 'heading', size: 'small', align: 'center' }

/** What one card or comment holds. */
function contents(type: string, item: Values): Values[] {
  if (type === 'testimonials') return [...words(item.quote, centred), ...words(item.name, title)]
  return [
    ...(item.image
      ? [
          {
            blockType: 'gallery',
            images: [{ image: item.image }],
            shape: 'round',
            width: 'tiny',
            align: 'center',
          },
        ]
      : []),
    ...words(item.title, title),
    ...words(item.text, { ...centred, size: 'small' }),
    ...(item.href
      ? [{ blockType: 'button', label: 'Find out more', href: item.href, align: 'center' }]
      : []),
  ]
}

/** The same block as things that can be made in the editor, one under another. */
function stacked(block: Values): Values[] {
  if (!retired(block)) return [block]
  if (block.blockType === 'heading') {
    const { text, level, font, size, colour, align, hideOnPhone } = block
    return text?.trim()
      ? [
          {
            blockType: 'richText',
            content: lexical(text.trim(), true),
            level: level ?? '2',
            font: font ?? 'heading',
            size: size ?? 'normal',
            colour: colour ?? 'default',
            align: align ?? 'left',
            ...(hideOnPhone ? { hideOnPhone } : {}),
          },
        ]
      : []
  }
  if (block.blockType === 'image') {
    return block.image
      ? [
          {
            blockType: 'gallery',
            images: [{ image: block.image, crop: block.crop, href: block.href }],
            width: block.width ?? 'full',
            shape: block.shape === 'round' ? 'round' : 'natural',
            align: block.align ?? 'center',
          },
        ]
      : []
  }
  if (block.blockType === 'carousel') {
    return (block.slides ?? []).flatMap((slide: Values) => (slide.blocks ?? []).flatMap(stacked))
  }
  if (block.blockType === 'table') {
    return (block.rows ?? []).flatMap((line: Values) =>
      words(line.cells?.split('\n').filter(Boolean).join(' – ')),
    )
  }
  return (block.items ?? []).flatMap((item: Values) => contents(block.blockType, item))
}

/** Cards and comments that can stand side by side. */
const several = (block: Values) =>
  ['features', 'testimonials'].includes(block.blockType) && (block.items?.length ?? 0) > 1

function columnsOf(block: Values): Values[][] {
  const items: Values[] = block.items
  const pictures = items.some((item) => item.image)
  const across = items.length === 2 ? 2 : pictures || items.length % 4 === 0 ? 4 : 3
  const width = across === 4 ? 'quarter' : across === 3 ? 'third' : 'half'
  const box = block.blockType === 'testimonials' || block.style === 'boxes' ? 'pink' : 'none'
  const columns = items.map((item) => ({ width, box, blocks: contents(block.blockType, item) }))
  const rows = []
  // Five are three and then two, as halves.
  for (let at = 0; at < columns.length; at += across) rows.push(columns.slice(at, at + across))
  return rows.map((row) =>
    across === 3 && row.length === 2 ? row.map((c) => ({ ...c, width: 'half' })) : row,
  )
}

/** One row as the rows that take its place. */
function upgradeRow(row: Values): Values[] {
  if (!needsUpgrade([row])) return [row]
  if (cardsByTop(row)) {
    // A box leaves less room across, so its title is a size down to keep words whole.
    const smaller = (block: Values) =>
      block.blockType === 'heading' ? { ...block, level: '3', size: 'normal' } : block
    row = {
      ...row,
      columns: row.columns.map((column: Values) => ({
        ...column,
        box: 'white',
        blocks: column.blocks.map(smaller),
      })),
    }
  }
  const only: Values | undefined = row.columns.length === 1 ? row.columns[0] : undefined
  // A column already in a box, or among others, keeps its cards inside it.
  const split = only && (only.box ?? 'none') === 'none' && only.blocks.some(several)
  if (!split) {
    return [
      {
        ...row,
        columns: row.columns.map((column: Values) => ({
          ...column,
          blocks: (column.blocks ?? []).flatMap(stacked),
        })),
      },
    ]
  }

  const { id: _id, columns: _columns, ...settings } = row
  const { id: _column, blocks, ...column } = only
  const pieces: Values[][] = []
  let run: Values[] = []
  const close = () => {
    if (run.length) pieces.push([{ ...column, blocks: run }])
    run = []
  }
  for (const block of blocks) {
    if (several(block)) {
      close()
      pieces.push(...columnsOf(block))
    } else run.push(...stacked(block))
  }
  close()

  const spacing = row.spacing ?? 'normal'
  return pieces.map((columns, i) => {
    const first = i === 0
    const last = i === pieces.length - 1
    const above = first && ['large', 'largeAbove'].includes(spacing)
    const below = last && ['large', 'largeBelow'].includes(spacing)
    return {
      ...settings,
      // A picture behind a title stays behind the title only, not once behind every row.
      ...(!first && row.background === 'image'
        ? { background: 'none', backgroundImage: null }
        : {}),
      edge: first ? (row.edge ?? 'none') : 'none',
      spacing:
        spacing === 'none'
          ? 'none'
          : above && below
            ? 'large'
            : above
              ? 'largeAbove'
              : below
                ? 'largeBelow'
                : 'normal',
      columns,
    }
  })
}

export const withoutRetired = (rows: Values[]): any[] => rows.flatMap(upgradeRow)

/* A database made before forms had their own place has form blocks with no form chosen. */

const formBlocks = (rows: Values[] | null | undefined): Values[] =>
  (rows ?? []).flatMap((row) =>
    (row.columns ?? []).flatMap((column: Values) =>
      (column.blocks ?? []).filter((block: Values) => block.blockType === 'form'),
    ),
  )

export const missingForm = (rows: Values[] | null | undefined) =>
  formBlocks(rows).some((block) => !block.form)

/**
 * Gives each form block without a form the one that the site's own copy of the page has in the
 * same place. If the page has a different number of forms, it is left for someone to choose.
 */
export function linkForms(rows: Values[], meant: number[]): Values[] {
  const found = formBlocks(rows)
  if (found.length !== meant.length) return rows
  return rows.map((row) => ({
    ...row,
    columns: row.columns.map((column: Values) => ({
      ...column,
      blocks: (column.blocks ?? []).map((block: Values) =>
        block.blockType === 'form' && !block.form
          ? { ...block, form: meant[found.indexOf(block)] }
          : block,
      ),
    })),
  }))
}
