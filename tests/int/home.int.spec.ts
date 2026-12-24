import { cleanup, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { getPayload } from 'payload'
import { afterEach, describe, expect, it } from 'vitest'

import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import config from '@/payload.config'
import { homeRows } from '@/upgrade/home'

afterEach(cleanup)

describe('Home page', () => {
  it('carries over what the old form held', () => {
    const rows = homeRows({
      intro: { headingTop: 'Made', headingBottom: 'With love', body: 'Words', image: 3 },
      cards: Array.from({ length: 4 }, (_, i) => ({ title: `Card ${i}`, href: '/a', image: i })),
      testimonials: [{ quote: 'Lovely', name: 'Ann' }],
      party: 9,
    })
    expect(rows.map((row) => row.columns.length)).toEqual([2, 3, 1, 1])
    expect(rows[1].columns[0]).toMatchObject({ width: 'third', box: 'card' })
    expect(rows[3].columns[0].blocks[1].slides).toHaveLength(1)
    expect(JSON.stringify(rows)).toContain('Card 3')
  })

  it('is empty when the old form was', () => {
    expect(homeRows({ intro: {}, cards: [], testimonials: [] })).toEqual([])
  })

  it('the header and footer cope with no content', async () => {
    const payload = await getPayload({ config: await config })
    const header = await payload.updateGlobal({
      slug: 'header',
      data: {
        phone: null,
        social: { facebook: null, instagram: null, login: null, school: null },
        menu: [],
      },
    })
    const footer = await payload.updateGlobal({
      slug: 'footer',
      data: { blocks: [], quickLinks: [], email: null, address: null },
    })

    render(createElement(Header, { data: header }))
    render(createElement(Footer, { data: footer, header }))
    expect(screen.getByRole('contentinfo').textContent).toContain('Copyright')
  })
})
