import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Rows } from '@/components/Rows'
import { safeHref } from '@/lib/links'
import type { Media, Page } from '@/payload-types'
import { heading } from '../helpers/heading'

type Block = NonNullable<NonNullable<Page['rows']>[number]['columns'][number]['blocks']>[number]

const media = {
  id: 1,
  alt: 'A cake',
  url: '/api/media/file/cake.jpg',
  width: 400,
  height: 300,
} as Media

const show = (...blocks: Block[]) =>
  render(createElement(Rows, { rows: [{ columns: [{ blocks }] }] }))

/** Rich text with one paragraph holding the given nodes. */
const richText = (...children: unknown[]) =>
  ({
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [{ type: 'paragraph', version: 1, format: '', indent: 0, children }],
    },
  }) as never

const text = (value: string) => ({
  type: 'text',
  text: value,
  version: 1,
  format: 0,
  detail: 0,
  mode: 'normal',
  style: '',
})

const link = (fields: object, label: string, type = 'link') => ({
  type,
  version: 3,
  fields,
  children: [text(label)],
})

afterEach(cleanup)

describe('safeHref', () => {
  it('allows site, web, mail and phone links', () => {
    for (const href of [
      '/contact/',
      'contact',
      '#top',
      'http://a.ie',
      'https://a.ie/x?y=1',
      'mailto:a@b.ie',
      'tel:0872765185',
      'HTTPS://a.ie',
    ]) {
      expect(safeHref(href), href).toBe(href)
    }
    expect(safeHref('  /contact/ ')).toBe('/contact/')
  })

  it('refuses other schemes, however they are disguised', () => {
    for (const href of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'java\nscript:alert(1)',
      '\u0001javascript:alert(1)',
      'data:text/html,x',
      'vbscript:x',
      '',
      '   ',
      null,
      undefined,
    ]) {
      expect(safeHref(href), JSON.stringify(href)).toBeUndefined()
    }
  })
})

describe('Rows', () => {
  it('renders nothing without rows', () => {
    for (const rows of [null, undefined, []]) {
      expect(render(createElement(Rows, { rows })).container.innerHTML).toBe('')
    }
  })

  it('copes with empty rows, columns, blocks and blank items', () => {
    const blank = ['richText', 'image', 'gallery', 'button', 'faq', 'form'].map(
      (blockType) => ({ blockType }) as Block,
    )
    const blankItems = [
      { blockType: 'gallery', images: [{}, { image: null }] },
      { blockType: 'faq', items: [{}, { answer: 'no question' }] },
      { blockType: 'form', form: { fields: [{}] } },
      { blockType: 'form', form: null },
      { blockType: 'form', form: 3 },
      { blockType: 'image', image: null, href: '/a/' },
    ] as Block[]

    const { container } = render(
      createElement(Rows, {
        rows: [
          { columns: [] },
          { columns: null as never },
          { columns: [{ blocks: null }, { blocks: [] }] },
          { background: 'image', backgroundImage: null, columns: [{ blocks: blank }] },
          { columns: [{ blocks: blankItems }] },
        ],
      }),
    )

    expect(container.textContent).toBe('')
    expect(container.querySelector('img, a, form, details, button, table, h1, h2, h3')).toBeNull()
  })

  it('a deleted picture leaves no broken image', () => {
    // A number is what is left when the media cannot be populated.
    const { container } = show(
      { blockType: 'image', image: 7 },
      { blockType: 'gallery', images: [{ image: 7 }, { image: media }] },
      {
        blockType: 'richText',
        content: {
          root: {
            type: 'root',
            format: '',
            indent: 0,
            version: 1,
            direction: 'ltr',
            children: [
              { type: 'upload', version: 3, relationTo: 'media', value: null },
              { type: 'upload', version: 3, relationTo: 'media', value: 7 },
            ],
          },
        },
      },
    )

    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(screen.getByRole('img', { name: 'A cake' })).toBeTruthy()
  })

  it('a javascript: address is never a link', () => {
    const href = 'javascript:alert(1)'
    const { container } = show(
      { blockType: 'image', image: media, href },
      { blockType: 'button', label: 'Press', href },
      {
        blockType: 'richText',
        content: richText(
          link({ linkType: 'custom', url: href }, 'typed'),
          link({ linkType: 'custom', url: href }, 'auto', 'autolink'),
        ),
      },
    )

    expect(container.querySelector('a')).toBeNull()
    // The words stay.
    expect(container.textContent).toContain('typed')
    expect(container.textContent).toContain('auto')
    expect(screen.getByRole('img', { name: 'A cake' })).toBeTruthy()
  })

  it('good links work, including links to pages, posts and products', () => {
    const internal = (relationTo: string, slug: string) =>
      link({ linkType: 'internal', doc: { relationTo, value: { slug } } }, slug)
    show(
      { blockType: 'button', label: 'Press', href: '/contact/' },
      {
        blockType: 'richText',
        content: richText(
          link({ linkType: 'custom', url: 'https://a.ie', newTab: true }, 'out'),
          internal('pages', 'weddings'),
          internal('products', 'gift-card'),
        ),
      },
    )
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')

    expect(href('Press')).toBe('/contact/')
    expect(href('out')).toBe('https://a.ie')
    expect(screen.getByRole('link', { name: 'out' }).getAttribute('rel')).toBe(
      'noopener noreferrer',
    )
    expect(href('weddings')).toBe('/weddings')
    expect(href('gift-card')).toBe('/product/gift-card')
  })

  it('empty style values fall back to the usual ones', () => {
    const none = { level: null, size: null, font: null, colour: null, align: null }
    const { container } = show({ ...heading('Hello'), ...none, level: '2' })

    expect(screen.getByRole('heading', { level: 2, name: 'Hello' }).className).toContain(
      'font-body',
    )
    expect(container.innerHTML).not.toContain('null')
  })

  it('a form sends the answers by their place on the form, and says so', async () => {
    const sent = vi.fn(async () => Response.json({ ok: true }))
    vi.stubGlobal('fetch', sent)
    const { container } = show({
      blockType: 'form',
      form: {
        id: 7,
        submitLabel: null,
        fields: [
          { label: 'Your name', type: null, required: true },
          { label: 'Flavour', type: 'select', options: 'Vanilla\r\n\nLemon\n' },
          { label: 'Message', type: 'textarea' },
        ],
      } as never,
    })

    expect(screen.getByRole('textbox', { name: /Your name/ }).hasAttribute('required')).toBe(true)
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Vanilla', 'Lemon'])
    fireEvent.change(screen.getByRole('textbox', { name: /Your name/ }), {
      target: { value: 'Ann' },
    })
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Thank you'))
    const [address, options] = sent.mock.calls[0] as unknown as [string, RequestInit]
    expect(address).toBe('/api/form-entry')
    expect(JSON.parse((options.body as FormData).get('entry') as string)).toMatchObject({
      form: 7,
      answers: { 0: 'Ann', 1: 'Vanilla', 2: '' },
      website: '',
    })
    vi.unstubAllGlobals()
  })

  it('a gallery with tabs shows one tab at a time', () => {
    const pictures = [
      { image: { ...media, id: 1, alt: 'First' }, group: 'Weddings' },
      { image: { ...media, id: 2, alt: 'Second' }, group: ' Birthdays ', caption: 'Dinosaur' },
      { image: { ...media, id: 3, alt: 'Third' }, group: 'Weddings' },
      // Its only picture was deleted, so this tab would be empty.
      { image: 7, group: 'Gone' },
      { image: { ...media, id: 4, alt: 'No tab' } },
    ]
    show({ blockType: 'gallery', images: pictures })
    const shown = () => screen.getAllByRole('img').map((img) => img.getAttribute('alt'))

    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Weddings',
      'Birthdays',
      'Other',
    ])
    expect(shown()).toEqual(['First', 'Third'])
    const first = screen.getByRole('img', { name: 'First' })
    fireEvent.click(screen.getByRole('button', { name: 'Birthdays' }))
    expect(shown()).toEqual(['Second'])
    // A new picture, not the old one still showing until the next has loaded.
    expect(screen.getByRole('img', { name: 'Second' })).not.toBe(first)
    expect(screen.getByText('Dinosaur')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Birthdays' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    expect(shown()).toEqual(['No tab'])
  })

  it('a gallery without tabs has no buttons', () => {
    show({ blockType: 'gallery', images: [{ image: media, group: ' ' }, { image: media }] })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('img')).toHaveLength(2)
  })

  it('a zigzag edge only shows on a coloured row', () => {
    const { container } = render(
      createElement(Rows, {
        rows: [
          { background: 'pink', edge: 'zigzag', columns: [] },
          { background: 'none', edge: 'zigzag', columns: [] },
          { background: 'image', backgroundImage: null, edge: 'zigzag', columns: [] },
          { background: 'pink', edge: null, columns: [{ box: null, blocks: [] }] },
        ],
      }),
    )
    expect(container.querySelectorAll('.edge-zigzag')).toHaveLength(1)
    expect(container.innerHTML).not.toContain('null')
  })

  it('a button can open an uploaded file', () => {
    const file = { ...media, url: '/api/media/file/recipes.pdf' }
    const { container } = show(
      { blockType: 'button', label: 'Recipes', file, href: '/contact/', colour: 'blush' },
      // The file was deleted and there is no link.
      { blockType: 'button', label: 'Gone', file: 7 },
    )
    const link = screen.getByRole('link', { name: 'Recipes' })
    expect(link.getAttribute('href')).toBe('/api/media/file/recipes.pdf')
    expect(container.textContent).not.toContain('Gone')
  })

  it('shows every kind of form question', () => {
    const { container } = show({
      blockType: 'form',
      form: {
        fields: [
          { label: 'Contact', type: 'name', required: true },
          { label: 'Date', type: 'text', help: 'Two weeks ahead' },
          { label: 'Year', type: 'checkboxes', required: true, options: 'Junior\nSenior' },
          { label: 'I understand', type: 'checkbox', ticked: true },
          { label: 'Level', type: 'select', placeholder: 'Please choose', options: 'New' },
          { label: 'No choices', type: 'checkboxes' },
        ],
      } as never,
    })

    const group = screen.getByRole('group', { name: /Contact/ })
    expect(group.querySelectorAll('input[required]')).toHaveLength(2)
    expect(screen.getByRole('textbox', { name: 'First Name' })).toBeTruthy()
    const date = screen.getByRole('textbox', { name: 'Date' })
    const hint = container.querySelector(`[id="${date.getAttribute('aria-describedby')}"]`)
    expect(hint?.textContent).toBe('Two weeks ahead')

    // One answer is enough when a group must be answered.
    const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement
    expect(box('Junior').required).toBe(true)
    fireEvent.click(box('Senior'))
    expect(box('Junior').required).toBe(false)
    fireEvent.click(box('Senior'))
    expect(box('Junior').required).toBe(true)

    expect(box('I understand').checked).toBe(true)
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual(['', null])
    expect(container.textContent).not.toContain('No choices')
    // Every box is named by its question's place, apart from the one that traps programs.
    const names = [...container.querySelectorAll('[name]')].map((e) => e.getAttribute('name'))
    expect(names.filter((name) => !/^q\d+$/.test(name!))).toEqual(['website'])
  })

  it('answers can hold pictures', () => {
    show({
      blockType: 'faq',
      items: [{ question: 'How much?', images: [{ image: media }, { image: 7 }, {}] }],
    })
    expect(screen.getAllByRole('img', { hidden: true })).toHaveLength(1)
  })

  it('a picture can have another behind it, unless either was deleted', () => {
    const behind = { ...media, id: 2, alt: 'Gold dust' }
    const { container } = show(
      { blockType: 'image', image: media, behind, shape: 'round', width: 'small' },
      { blockType: 'image', image: media, behind: 7 },
      { blockType: 'image', image: 7, behind },
    )
    expect(container.querySelectorAll('img')).toHaveLength(3)
    expect(screen.getAllByRole('img', { name: 'Gold dust' })).toHaveLength(1)
  })

  it('shows one picture of Pictures at its size, round, on the left and linking', () => {
    const { container } = show({
      blockType: 'gallery',
      images: [{ image: media, href: '/a/' }],
      width: 'small',
      align: 'left',
      shape: 'round',
    })
    expect(container.querySelector('.block-image.width-small.shape-round.place-left')).toBeTruthy()
    expect(container.querySelector('a')!.getAttribute('href')).toBe('/a/')
  })

  it('links a picture among several, but never to a javascript: address', () => {
    const { container } = show({
      blockType: 'gallery',
      images: [
        { image: media, href: '/a/' },
        { image: media, href: 'javascript:alert(1)' },
      ],
    })
    expect([...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/a/'])
    expect(container.querySelectorAll('img')).toHaveLength(2)
  })

  it('gives words in a heading style real heading tags, for search engines', () => {
    const words = (more: object) => ({ ...heading('One\nTwo'), level: null, ...more })
    const { container } = show(
      heading('Title\nof the page', '1'),
      words({ font: 'card' }),
      words({ font: 'body' }),
    )
    const title = container.querySelector('h1.block-heading.level-1')!
    expect(title.querySelectorAll('br')).toHaveLength(1)
    expect(container.querySelectorAll('h3.as-heading')).toHaveLength(1)
    expect(container.querySelectorAll('.prose p')).toHaveLength(1)
  })

  it('hides on phones whatever is asked to be, row, column or item', () => {
    const { container } = render(
      createElement(Rows, {
        rows: [
          {
            hideOnPhone: true,
            columns: [
              { hideOnPhone: true, blocks: [{ ...heading('A'), hideOnPhone: true }] },
              { blocks: [heading('B')] },
            ],
          },
        ],
      }),
    )
    expect(container.querySelectorAll('.hide-on-phone')).toHaveLength(3)
  })

  it('stacks a gallery set to large columns into three, keeping every picture', () => {
    const images = Array.from({ length: 7 }, () => ({ image: media }))
    const { container } = show({ blockType: 'gallery', images, layout: 'columns' })
    const columns = container.querySelectorAll('.gallery-columns ul')
    expect(columns).toHaveLength(3)
    expect([...columns].map((column) => column.children.length)).toEqual([3, 2, 2])
  })
})
