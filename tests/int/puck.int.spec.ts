import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

import { fromPuck, textRuns, toPuck, withRun } from '../../src/puck/convert'

const content = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/seed/content')

/** Without what Payload treats the same as missing. */
const tidy = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (_, v) => (v === null || v === false || v === '' ? undefined : v)),
  )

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

  it('changes the words of formatted text without changing its formatting', () => {
    const text = (words: string, format = 0) => ({ type: 'text', text: words, format })
    const value = {
      root: {
        type: 'root',
        children: [{ type: 'paragraph', children: [text('a'), text('b', 1)] }],
      },
    }
    expect(textRuns(value)).toEqual(['a', 'b'])
    expect(withRun(value, 1, 'c').root.children[0].children).toEqual([text('a'), text('c', 1)])
  })
})
