/*
 * The home page was a form of its own in the admin. It is a page like the others now, and this
 * lays out what the form held as rows. Used to bring an older database up to date.
 */

// Content as Payload holds it, or as the seed files write it.
type Values = Record<string, any>

const lexical = (lines: string[]) => {
  const base = { direction: 'ltr', format: '', indent: 0, version: 1 }
  const text = (words: string) => ({
    type: 'text',
    text: words,
    detail: 0,
    format: 0,
    mode: 'normal',
    style: '',
    version: 1,
  })
  return {
    root: {
      ...base,
      type: 'root',
      children: [
        {
          ...base,
          type: 'paragraph',
          textFormat: 0,
          children: lines.flatMap((line, i) => [
            ...(i ? [{ type: 'linebreak', version: 1 }] : []),
            text(line),
          ]),
        },
      ],
    },
  }
}

/** A Text item, or nothing if there are no words. */
const words = (value: string | null | undefined, look: Values = {}) =>
  value?.trim()
    ? [
        {
          blockType: 'richText',
          content: lexical(value.trim().split('\n')),
          font: 'body',
          size: 'normal',
          colour: 'default',
          align: 'center',
          ...look,
        },
      ]
    : []

const picture = (image: unknown, look: Values = {}) =>
  image
    ? [{ blockType: 'gallery', images: [{ image }], shape: 'natural', width: 'full', ...look }]
    : []

const button = (label: string | null | undefined, href: string | null | undefined) =>
  label && href
    ? [{ blockType: 'button', label, href, colour: 'pink', align: 'center', small: true }]
    : []

const heading = { font: 'heading', level: '2', size: 'normal' }

export function homeRows({
  intro,
  cards,
  testimonials,
  ornament,
  party,
}: {
  intro?: Values | null
  cards?: Values[] | null
  testimonials?: Values[] | null
  /** The little swirl under the welcome. */
  ornament?: unknown
  /** The picture behind the comments. */
  party?: unknown
}): Values[] {
  const welcome = [
    ...words([intro?.headingTop, intro?.headingBottom].filter(Boolean).join('\n'), {
      ...heading,
      level: '1',
      colour: 'pink',
    }),
    ...picture(ornament, { width: 'tiny', align: 'center' }),
    ...words(intro?.body),
    ...button(intro?.buttonLabel, intro?.buttonHref),
  ]
  const half = [welcome, picture(intro?.image)].filter((blocks) => blocks.length)

  const shown = (cards ?? []).map((card) => ({
    box: 'card',
    blocks: [
      ...picture(card.image),
      ...words(card.title, { ...heading, level: '3' }),
      ...words(card.text, { size: 'small' }),
      ...button('Learn more', card.href),
    ],
  }))

  const comments = (testimonials ?? []).map((item) => ({
    box: 'pink',
    blocks: [
      ...words(item.quote),
      ...words(item.name, { font: 'heading', level: '3', size: 'small' }),
    ],
  }))

  return [
    ...(half.length
      ? [
          {
            background: 'sprinkles',
            spacing: 'large',
            columns: half.map((blocks) => ({
              width: half.length > 1 ? 'half' : 'full',
              blocks,
            })),
          },
        ]
      : []),
    // Three cards to a row.
    ...Array.from({ length: Math.ceil(shown.length / 3) }, (_, i) => ({
      spacing: 'large',
      columns: shown.slice(i * 3, i * 3 + 3).map((card) => ({ ...card, width: 'third' })),
    })),
    ...(comments.length
      ? [
          {
            ...(party
              ? { background: 'image', backgroundImage: party, backgroundFit: 'whole' }
              : { background: 'blush' }),
            edge: 'clouds',
            spacing: 'largeAbove',
            columns: [
              {
                width: 'full',
                blocks: [
                  ...words('Testimonials', { ...heading, size: 'xlarge', colour: 'pink' }),
                  {
                    blockType: 'slider',
                    perView: '1',
                    arrows: 'below',
                    auto: 'normal',
                    width: 80,
                    slides: comments,
                  },
                ],
              },
            ],
          },
        ]
      : []),
  ]
}
