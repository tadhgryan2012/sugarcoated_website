import { describe, expect, it } from 'vitest'

import { needsUpgrade, withoutRetired } from '@/upgrade/convert'

const card = (title: string) => ({ title, text: `About ${title}` })
const text = (value: string) => ({ blockType: 'richText', content: value })
const cards = (n: number, more: object = {}) => ({
  blockType: 'features',
  style: 'boxes',
  items: Array.from({ length: n }, (_, i) => card(`Card ${i + 1}`)),
  ...more,
})
const types = (rows: any[]) =>
  rows.map((row) => row.columns.map((c: any) => c.blocks.map((b: any) => b.blockType).join('+')))
const words = (block: any): string =>
  block.content.root.children
    .flatMap((p: any) => p.children.map((t: any) => t.text ?? '\n'))
    .join('')

describe('taking out cards, comments, tables and carousels', () => {
  it('leaves other rows exactly as they are', () => {
    const rows = [{ background: 'grey', columns: [{ blocks: [text('a')] }] }]
    expect(needsUpgrade(rows)).toBe(false)
    expect(withoutRetired(rows)).toEqual(rows)
  })

  it('makes cards into rows of boxed columns, keeping what was around them', () => {
    const [before, first, second, after] = withoutRetired([
      {
        background: 'grey',
        edge: 'clouds',
        spacing: 'large',
        columns: [{ width: 'full', blocks: [text('before'), cards(5), text('after')] }],
      },
    ])
    expect(types([before, first, second, after])).toEqual([
      ['richText'],
      ['richText+richText', 'richText+richText', 'richText+richText'],
      ['richText+richText', 'richText+richText'],
      ['richText'],
    ])
    expect(first.columns.map((c: any) => [c.width, c.box])).toEqual(
      Array(3).fill(['third', 'pink']),
    )
    expect(words(first.columns[0].blocks[0])).toBe('Card 1')
    expect(first.columns[0].blocks[0]).toMatchObject({ font: 'heading', align: 'center' })
    expect(words(second.columns[1].blocks[1])).toBe('About Card 5')
    expect(
      [before, first, second, after].map((r: any) => [r.background, r.edge, r.spacing]),
    ).toEqual([
      ['grey', 'clouds', 'largeAbove'],
      ['grey', 'none', 'normal'],
      ['grey', 'none', 'normal'],
      ['grey', 'none', 'largeBelow'],
    ])
  })

  it('puts cards with pictures four across, with a picture the editor can make', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ ...card(`${i}`), image: i + 1 }))
    const rows = withoutRetired([{ columns: [{ blocks: [{ blockType: 'features', items }] }] }])
    expect(rows.map((r: any) => r.columns.length)).toEqual([4, 4, 2])
    expect(rows[2].columns[0]).toMatchObject({ width: 'quarter', box: 'none' })
    expect(rows[0].columns[0].blocks[0]).toEqual({
      blockType: 'gallery',
      images: [{ image: 1 }],
      shape: 'round',
      width: 'tiny',
      align: 'center',
    })
  })

  it('makes a single picture into Pictures, as it looked and linking where it did', () => {
    const rows = [
      {
        columns: [
          {
            blocks: [
              { blockType: 'image', image: 1, width: 'small', shape: 'round', href: '/a/' },
              { blockType: 'image', image: 2, behind: 3 },
            ],
          },
        ],
      },
    ]
    expect(needsUpgrade(rows)).toBe(true)
    const [picture, layered] = withoutRetired(rows)[0].columns[0].blocks
    expect(picture).toEqual({
      blockType: 'gallery',
      images: [{ image: 1, crop: undefined, href: '/a/' }],
      width: 'small',
      shape: 'round',
      align: 'center',
    })
    // Nothing else can put one picture behind another, so that one stays.
    expect(layered.blockType).toBe('image')
  })

  it('keeps one card, or cards beside other columns, where they are', () => {
    const rows = withoutRetired([
      { columns: [{ box: 'pink', blocks: [cards(1)] }] },
      { columns: [{ blocks: [cards(2)] }, { blocks: [text('beside')] }] },
    ])
    expect(types(rows)).toEqual([
      ['richText+richText'],
      ['richText+richText+richText+richText', 'richText'],
    ])
    expect(rows[0].columns[0].box).toBe('pink')
  })

  it('keeps a picture background to the title when comments follow it', () => {
    const items = Array.from({ length: 6 }, (_, i) => ({ quote: `Lovely ${i}`, name: 'Sam' }))
    const [title, ...rest] = withoutRetired([
      {
        background: 'image',
        backgroundImage: 7,
        columns: [{ blocks: [text('Title'), { blockType: 'testimonials', items }] }],
      },
    ])
    expect(title).toMatchObject({ background: 'image', backgroundImage: 7 })
    expect(rest.map((r: any) => [r.background, r.columns.length])).toEqual([
      ['none', 3],
      ['none', 3],
    ])
    expect(words(rest[0].columns[0].blocks[1])).toBe('Sam')
  })

  it('keeps what was in a carousel, and the words of a table', () => {
    const [row] = withoutRetired([
      {
        columns: [
          {
            blocks: [
              {
                blockType: 'carousel',
                slides: [{ blocks: [text('one')] }, { blocks: [cards(1)] }],
              },
              { blockType: 'table', rows: [{ cells: 'Size\nPrice' }] },
            ],
          },
          { blocks: [] },
        ],
      },
    ])
    expect(row.columns[0].blocks.map((b: any) => b.blockType)).toEqual(Array(4).fill('richText'))
    expect(words(row.columns[0].blocks[3])).toBe('Size – Price')
  })
})
