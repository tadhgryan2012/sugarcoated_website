import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

import { fromPuck, toPuck } from '../../src/puck/convert'
import { htmlToLexical, lexicalToHtml } from '../../src/puck/richText'

const content = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/seed/content')

/** Without what Payload treats the same as missing. */
const tidy = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (_, v) => (v === null || v === false || v === '' ? undefined : v)),
  )

/* eslint-disable @typescript-eslint/no-explicit-any */
describe('Page layout in the visual editor', () => {
  it('goes there and back with nothing lost, on every page', () => {
    let checked = 0
    for (const folder of ['pages', 'posts']) {
      for (const name of fs.readdirSync(path.join(content, folder))) {
        const { rows } = JSON.parse(fs.readFileSync(path.join(content, folder, name), 'utf8'))
        if (!rows?.length) continue
        // What was not set comes back as the usual choice, which looks the same.
        const back = fromPuck(toPuck(rows))
        expect(back, name).toMatchObject(tidy(rows) as object[])
        expect(tidy(fromPuck(toPuck(back))), name).toEqual(tidy(back))
        checked++
      }
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('keeps a carousel, its slides and what is in them', () => {
    const rows = [
      {
        columns: [
          {
            blocks: [
              {
                blockType: 'carousel',
                id: 'a'.repeat(24),
                perView: '2',
                auto: 'slow',
                slides: [
                  {
                    id: 'b'.repeat(24),
                    blocks: [{ blockType: 'button', id: 'c'.repeat(24), label: 'Go', href: '/' }],
                  },
                  { id: 'd'.repeat(24), blocks: [] },
                ],
              },
            ],
          },
        ],
      },
    ]
    const data = toPuck(rows)
    const carousel = data.content[0].props.columns[0].props.blocks[0]
    expect(carousel.props.slides.map((slide: { type: string }) => slide.type)).toEqual([
      'slide',
      'slide',
    ])
    expect(fromPuck(data)[0].columns[0].blocks[0]).toMatchObject(rows[0].columns[0].blocks[0])
  })

  it('offers size and lettering as one choice', () => {
    const rows = [
      {
        columns: [
          {
            blocks: [
              { blockType: 'heading', text: 'A', level: '3', font: 'heading', size: 'xlarge' },
              { blockType: 'richText', content: null, font: 'body', size: 'large' },
            ],
          },
        ],
      },
    ]
    const data = toPuck(rows)
    const [heading, words] = data.content[0].props.columns[0].props.blocks
    expect(heading.props.style).toBe('3/heading/xlarge')
    expect(words.props.style).toBe('body/large')
    words.props.style = 'heading/xlarge'
    expect(fromPuck(data)[0].columns[0].blocks[1]).toMatchObject({
      font: 'heading',
      size: 'xlarge',
    })
  })

  it('saves pictures and forms as links, and leaves new ids to the database', () => {
    const data = toPuck([])
    data.content.push({
      type: 'image',
      props: { id: 'image-123', image: { id: 7, url: '/x.jpg' }, width: 'full' },
    })
    // An item dropped outside any row gets a row and a column of its own.
    expect(fromPuck(data)).toEqual([
      expect.objectContaining({
        columns: [
          expect.objectContaining({
            blocks: [expect.objectContaining({ blockType: 'image', image: 7 })],
          }),
        ],
      }),
    ])
    expect(JSON.stringify(fromPuck(data))).not.toContain('image-123')
  })

  it('turns formatted text into HTML and back without losing any of it', () => {
    /** What a reader would notice. */
    const seen = (node: any): unknown => ({
      type: node.type,
      tag: node.tag,
      text: node.text,
      format: node.type === 'text' ? node.format : undefined,
      url: node.fields?.url,
      children: node.children?.map(seen),
    })
    let checked = 0
    for (const folder of ['pages', 'posts']) {
      for (const name of fs.readdirSync(path.join(content, folder))) {
        JSON.parse(fs.readFileSync(path.join(content, folder, name), 'utf8'), (_, value) => {
          if (value?.blockType !== 'richText' || !value.content) return value
          const back = htmlToLexical(lexicalToHtml(value.content))
          expect(seen(back.root), name).toEqual(seen(value.content.root))
          checked++
          return value
        })
      }
    }
    expect(checked).toBeGreaterThan(50)
  })

  it('keeps bold, links and lists that are typed on the page', () => {
    const html =
      '<h2>Title</h2><p><strong>Bold</strong> and <a href="/contact">a link</a></p>' +
      '<ul><li><p>one</p><ul><li><p>under one</p></li></ul></li></ul><ol><li><p>first</p></li></ol>'
    expect(lexicalToHtml(htmlToLexical(html))).toBe(html)
  })
})
