import { getPayload, Payload } from 'payload'
import { render, screen, cleanup } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import Shop from '@/app/(frontend)/shop/page'
import { ShopList } from '@/components/ShopList'
import { POST as checkout } from '@/app/api/checkout/route'
import config from '@/payload.config'

const createSession = vi.hoisted(() => vi.fn())
vi.mock('@/lib/stripe', () => ({
  stripe: () => ({ checkout: { sessions: { create: createSession } } }),
}))

let payload: Payload
let mediaId: number

const richText = (text: string) => ({
  root: {
    type: 'root',
    format: '' as const,
    indent: 0,
    version: 1,
    direction: 'ltr' as const,
    children: [
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'text', text, version: 1 }],
      },
    ],
  },
})

async function clear() {
  for (const collection of ['pages', 'posts', 'products'] as const) {
    await payload.delete({ collection, where: { id: { exists: true } } })
  }
  await payload.delete({ collection: 'media', where: { alt: { equals: 'model test' } } })
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await clear()
  const media = await payload.create({
    collection: 'media',
    data: { alt: 'model test' },
    filePath: 'src/seed/images/homeimage.jpg',
  })
  mediaId = media.id
})

afterAll(async () => {
  cleanup()
  await clear()
})

describe('Content model', () => {
  it('a page saves and reads back rows, columns and every block', async () => {
    const style = { size: 'large', font: 'card', colour: 'plum', align: 'center' } as const
    const { id: formId } = await payload.create({
      collection: 'forms',
      data: {
        title: 'Every question',
        note: '* needed',
        submitLabel: 'Send',
        fields: (
          [
            ...(['text', 'name', 'email', 'tel', 'textarea', 'select', 'checkbox'] as const),
            ...(['checkboxes', 'date', 'number'] as const),
          ] as const
        ).map((type) => ({
          label: type,
          type,
          required: true,
          help: 'A hint',
          ticked: type === 'checkbox',
          options: type === 'select' ? 'One\nTwo' : null,
        })),
      },
    })
    const blocks = [
      { blockType: 'heading' as const, text: 'Hello', level: '1' as const, ...style },
      { blockType: 'richText' as const, content: richText('Words'), ...style },
      {
        blockType: 'richText' as const,
        content: richText('Words'),
        bullets: 'arrows' as const,
        spacedList: true,
        indent: true,
        smallOnPhone: true,
      },
      { blockType: 'table' as const, rows: [{ cells: 'One\nTwo' }] },
      { blockType: 'image' as const, image: mediaId, width: 'medium' as const, href: '/a/' },
      {
        blockType: 'image' as const,
        image: mediaId,
        width: 'icon' as const,
        shape: 'round' as const,
        align: 'left' as const,
        behind: mediaId,
      },
      { blockType: 'gallery' as const, images: [{ image: mediaId }, { image: mediaId }] },
      { blockType: 'button' as const, label: 'Go', href: '/contact/' },
      {
        blockType: 'button' as const,
        label: 'Open',
        file: mediaId,
        colour: 'blush' as const,
        fullWidth: true,
        small: true,
        align: 'left' as const,
      },
      {
        blockType: 'features' as const,
        items: [{ image: mediaId, title: 'T', text: 'Body', href: '/b/' }],
      },
      { blockType: 'features' as const, style: 'boxes' as const, items: [{ title: 'One\nTwo' }] },
      {
        blockType: 'faq' as const,
        items: [{ question: 'Q?', answer: 'A.', images: [{ image: mediaId }] }],
      },
      { blockType: 'testimonials' as const, items: [{ quote: 'Lovely', name: 'Ann' }] },
      { blockType: 'form' as const, form: formId, width: 'narrow' as const },
    ]

    const { id } = await payload.create({
      collection: 'pages',
      data: {
        title: 'Everything',
        slug: 'cakes/everything',
        description: 'All blocks',
        plainPage: true,
        _status: 'published',
        rows: [
          {
            background: 'image',
            backgroundImage: mediaId,
            backgroundFit: 'whole',
            edge: 'clouds',
            width: 'narrow',
            align: 'top',
            reverseOnPhone: true,
            spacing: 'large',
            columns: [
              { width: 'twoThirds', blocks },
              { width: 'third', box: 'white', blocks: [] },
            ],
          },
        ],
      },
    })

    const page = await payload.findByID({ collection: 'pages', id, depth: 0 })
    expect(page).toMatchObject({
      title: 'Everything',
      slug: 'cakes/everything',
      description: 'All blocks',
      plainPage: true,
    })
    expect(page.rows).toHaveLength(1)
    expect(page.rows![0]).toMatchObject({
      background: 'image',
      backgroundImage: mediaId,
      backgroundFit: 'whole',
      edge: 'clouds',
      width: 'narrow',
      align: 'top',
      reverseOnPhone: true,
      spacing: 'large',
    })
    expect(page.rows![0].columns[1].box).toBe('white')
    expect(page.rows![0].columns.map((c) => c.width)).toEqual(['twoThirds', 'third'])
    expect(page.rows![0].columns[0].blocks).toMatchObject(blocks)
  })

  it('anonymous can read published, not draft, pages', async () => {
    await payload.create({
      collection: 'pages',
      data: { title: 'Live', slug: 'live', _status: 'published' },
    })
    await payload.create({
      collection: 'pages',
      data: { title: 'Hidden', slug: 'hidden', _status: 'draft' },
    })

    const { docs } = await payload.find({
      collection: 'pages',
      overrideAccess: false,
      where: { slug: { in: ['live', 'hidden'] } },
    })
    expect(docs.map((d) => d.slug)).toEqual(['live'])
  })

  it('anonymous can read published, not draft, posts, and all products', async () => {
    const date = '2026-01-01T00:00:00.000Z'
    await payload.create({
      collection: 'posts',
      data: {
        title: 'Live',
        slug: 'blog/live',
        date,
        category: 'blog',
        image: mediaId,
        excerpt: 'Short',
        body: richText('Long'),
        description: 'About',
        _status: 'published',
      },
    })
    await payload.create({
      collection: 'posts',
      data: { title: 'Hidden', slug: 'blog/hidden', date, _status: 'draft' },
    })
    await payload.create({ collection: 'products', data: { name: 'Live', slug: 'live' } })

    const posts = await payload.find({ collection: 'posts', overrideAccess: false })
    expect(posts.docs.map((d) => d.title)).toEqual(['Live'])
    const products = await payload.find({ collection: 'products', overrideAccess: false })
    expect(products.docs.map((d) => d.name)).toEqual(['Live'])
  })

  it('a product saves without a price', async () => {
    const product = await payload.create({
      collection: 'products',
      data: {
        name: 'Gift card',
        slug: 'gift-card',
        categories: ['booking-links', 'workshops'],
        gallery: [{ image: mediaId }],
        details: richText('From €10'),
      },
    })
    expect(product.price ?? null).toBeNull()
    expect(product.categories).toEqual(['booking-links', 'workshops'])
    expect(product.gallery).toHaveLength(1)
  })

  it('a product without a price has no Buy button and cannot be checked out', async () => {
    const { docs } = await payload.find({
      collection: 'products',
      where: { slug: { equals: 'gift-card' } },
    })

    render(await ShopList(Shop().props))
    expect(screen.getByRole('heading', { name: 'Gift card' })).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()

    const body = new FormData()
    body.set('id', String(docs[0].id))
    const res = await checkout(
      new Request('http://localhost/api/checkout', { method: 'POST', body }),
    )
    expect(res.status).toBe(409)
  })

  it('a product given a price can be checked out', async () => {
    createSession.mockResolvedValue({ url: 'https://checkout.example/1' })
    const { id } = await payload.create({
      collection: 'products',
      data: { name: 'By hand', price: 8.5 },
    })
    const body = new FormData()
    body.set('id', String(id))
    const res = await checkout(
      new Request('http://localhost/api/checkout', { method: 'POST', body }),
    )
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://checkout.example/1')
    const [{ line_items, metadata }] = createSession.mock.calls[0]
    expect(line_items[0].price_data).toMatchObject({
      unit_amount: 850,
      product_data: { name: 'By hand' },
    })
    expect(metadata).toEqual({ productId: String(id) })
    await payload.delete({ collection: 'products', id })
  })

  it('colour outside the presets is rejected', async () => {
    await expect(
      payload.create({
        collection: 'pages',
        data: {
          title: 'Bad',
          slug: 'bad',
          _status: 'published',
          rows: [
            {
              columns: [
                { blocks: [{ blockType: 'heading', text: 'x', colour: '#ff0000' as 'pink' }] },
              ],
            },
          ],
        },
      }),
    ).rejects.toThrow(/colour/i)
  })

  it('addresses must be unique and have no slash at either end', async () => {
    const create = (slug: string) =>
      payload.create({ collection: 'pages', data: { title: 'S', slug, _status: 'published' } })

    await expect(create('/about')).rejects.toThrow(/web address|slug/i)
    await expect(create('about/')).rejects.toThrow(/web address|slug/i)
    await create('about')
    await expect(create('about')).rejects.toThrow(/web address|slug/i)
  })

  it('products with an empty address do not clash', async () => {
    for (const name of ['No address 1', 'No address 2']) {
      const product = await payload.create({
        collection: 'products',
        data: { name, slug: '' },
      })
      expect(product.slug ?? null).toBeNull()
    }
  })

  const page = (slug: string) =>
    payload.create({ collection: 'pages', data: { title: 'S', slug, _status: 'published' } })
  const post = (slug: string) =>
    payload.create({
      collection: 'posts',
      data: { title: 'S', slug, date: '2026-01-01T00:00:00.000Z', _status: 'published' },
    })

  it('page and post addresses are small letters, numbers and hyphens', async () => {
    for (const slug of [
      'Weddings',
      'our cakes',
      'a//b',
      'cakes?x=1',
      'caf\u00e9',
      '../a',
      'a.html',
    ]) {
      await expect(page(slug), slug).rejects.toThrow(/web address|slug/i)
      await expect(post(slug), slug).rejects.toThrow(/web address|slug/i)
    }
  })

  it('addresses the site already uses are refused', async () => {
    const reserved = ['admin', 'api/x', 'shop', 'product/x', 'product-category', 'blog', 'my-route']
    for (const slug of reserved) {
      await expect(page(slug), slug).rejects.toThrow(/web address|slug/i)
      await expect(post(slug), slug).rejects.toThrow(/web address|slug/i)
    }
    await expect(post('blog/a-reserved-check')).resolves.toBeDefined()
    await expect(page('shop-window')).resolves.toBeDefined()
  })

  it('a page and a post cannot share an address, even as drafts', async () => {
    await page('shared-page')
    await expect(post('shared-page')).rejects.toThrow(/web address|slug/i)
    await post('shared-post')
    await expect(page('shared-post')).rejects.toThrow(/web address|slug/i)

    await payload.create({
      collection: 'pages',
      data: { title: 'D', slug: 'shared-draft', _status: 'draft' },
      draft: true,
    })
    await expect(post('shared-draft')).rejects.toThrow(/web address|slug/i)
  })

  it('product addresses are small letters, numbers and hyphens', async () => {
    for (const slug of ['Gift', 'gift card', 'a/b']) {
      await expect(
        payload.create({ collection: 'products', data: { name: 'S', slug } }),
        slug,
      ).rejects.toThrow(/web address|slug/i)
    }
  })

  it('duplicating gives each copy its own valid address', async () => {
    const product = await payload.create({
      collection: 'products',
      data: { name: 'Copy me', slug: 'copy-me' },
    })
    const first = await page('copy-page')
    const second = await post('blog/copy-post')

    for (const [collection, id, slug] of [
      ['products', product.id, 'copy-me'],
      ['pages', first.id, 'copy-page'],
      ['posts', second.id, 'blog/copy-post'],
    ] as const) {
      const once = await payload.duplicate({ collection, id })
      const twice = await payload.duplicate({ collection, id })
      expect([once.slug, twice.slug], collection).toEqual([`${slug}-copy`, `${slug}-copy-2`])
    }
  })

  it('a copy avoids an address a page already uses for a post, and keeps no address empty', async () => {
    const original = await post('taken')
    await page('taken-copy')
    const copy = await payload.duplicate({ collection: 'posts', id: original.id })
    expect(copy.slug).toBe('taken-copy-2')

    const product = await payload.create({ collection: 'products', data: { name: 'Plain' } })
    const plain = await payload.duplicate({ collection: 'products', id: product.id })
    expect(plain.slug ?? null).toBeNull()
  })
})
