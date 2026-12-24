import fs from 'fs'
import os from 'os'
import path from 'path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { isPaidPage, isRemovedPage, isRestricted } from '../../scripts/import/restricted'
import config from '@/payload.config'
import { contentDir, imageDir, seedDocuments } from '@/seed/documents'
import { heading } from '../helpers/heading'

let payload: Payload
let dir: string

const picture = { file: 'homeimage.jpg', alt: 'A cake' }

const paragraph = (text: string) => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: null,
    children: [
      {
        type: 'paragraph',
        version: 1,
        format: '',
        indent: 0,
        direction: null,
        children: [
          { type: 'text', text, version: 1, format: 0, detail: 0, mode: 'normal', style: '' },
        ],
      },
      {
        type: 'upload',
        id: 'a1',
        version: 3,
        format: '',
        relationTo: 'media',
        fields: null,
        value: picture,
      },
    ],
  },
})

const form = { title: 'Seeded form', fields: [{ label: 'Name', type: 'text' }] }
const formBlock = { blockType: 'form', form: { formKey: 'one' } }

const documents = {
  forms: form,
  pages: {
    slug: 'seeded-page',
    title: 'Seeded page',
    rows: [
      {
        background: 'image',
        backgroundImage: picture,
        columns: [
          {
            blocks: [
              heading('Hello'),
              formBlock,
              { blockType: 'image', image: picture },
              {
                blockType: 'gallery',
                images: [
                  { image: picture },
                  // Another picture that happens to have the same description.
                  { image: { file: '4-weddingcakes.jpg', alt: 'A cake' } },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  posts: {
    slug: 'blog/seeded-post',
    title: 'Seeded post',
    date: '2025-01-10T00:00:00.000Z',
    image: picture,
    body: paragraph('Post text'),
  },
  products: { slug: 'seeded-product', name: 'Seeded product', image: picture },
}

const nothing = { forms: 0, sections: 0, pages: 0, posts: 0, products: 0 }
const everything = { forms: 1, sections: 0, pages: 1, posts: 1, products: 1 }

async function clear() {
  for (const collection of ['pages', 'posts', 'products', 'forms', 'media'] as const) {
    await payload.delete({
      collection,
      where: { id: { exists: true } },
      context: { removingEverything: true },
    })
  }
}

const mediaCount = async () => (await payload.count({ collection: 'media' })).totalDocs

describe('Seeding pages, posts and products', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-'))
    for (const [collection, document] of Object.entries(documents)) {
      fs.mkdirSync(path.join(dir, collection))
      fs.writeFileSync(path.join(dir, collection, 'one.json'), JSON.stringify(document))
    }
  })

  beforeEach(clear)

  afterAll(async () => {
    await clear()
    fs.rmSync(dir, { recursive: true })
  })

  it('seeds documents once', async () => {
    await expect(seedDocuments(payload, dir)).resolves.toEqual(everything)

    // What a visitor sees: published, with every picture in place.
    const [page] = (await payload.find({ collection: 'pages', overrideAccess: false })).docs
    expect(page).toMatchObject({ slug: 'seeded-page', title: 'Seeded page', _status: 'published' })
    expect(page.rows?.[0].backgroundImage).toMatchObject({ alt: 'A cake' })
    const blocks = page.rows?.[0].columns[0].blocks
    expect(blocks?.[2]).toMatchObject({ image: { alt: 'A cake' } })
    const [first, second] = (blocks?.[3] as { images: { image: { id: number } }[] }).images
    expect(first.image.id).not.toBe(second.image.id)

    const [post] = (await payload.find({ collection: 'posts', overrideAccess: false })).docs
    expect(post).toMatchObject({ slug: 'blog/seeded-post', image: { alt: 'A cake' } })
    expect(post.body?.root.children[1]).toMatchObject({ value: { alt: 'A cake' } })
    const [product] = (await payload.find({ collection: 'products', overrideAccess: false })).docs
    expect(product).toMatchObject({ name: 'Seeded product', image: { alt: 'A cake' } })
  })

  it('a page links to its form, which is kept in one place', async () => {
    await seedDocuments(payload, dir)
    const [saved] = (await payload.find({ collection: 'forms' })).docs
    await payload.update({ collection: 'forms', id: saved.id, data: { title: 'Changed once' } })

    const [page] = (await payload.find({ collection: 'pages', overrideAccess: false })).docs
    expect(page.rows?.[0].columns[0].blocks?.[1]).toMatchObject({
      blockType: 'form',
      form: { id: saved.id, title: 'Changed once' },
    })
    // Adding the page again links the same form and keeps the change.
    await payload.delete({ collection: 'pages', id: page.id })
    await expect(seedDocuments(payload, dir)).resolves.toEqual({ ...nothing, pages: 1 })
    expect((await payload.find({ collection: 'forms' })).docs).toMatchObject([
      { title: 'Changed once' },
    ])
  })

  it('second run creates nothing', async () => {
    await seedDocuments(payload, dir)
    await expect(seedDocuments(payload, dir)).resolves.toEqual(nothing)
    for (const collection of ['pages', 'posts', 'products'] as const) {
      expect((await payload.count({ collection })).totalDocs).toBe(1)
    }
  })

  it('edited page is kept', async () => {
    await seedDocuments(payload, dir)
    const { id } = (await payload.find({ collection: 'pages' })).docs[0]
    await payload.update({ collection: 'pages', id, data: { title: 'Changed', rows: [] } })

    await expect(seedDocuments(payload, dir)).resolves.toEqual(nothing)
    expect(await payload.findByID({ collection: 'pages', id })).toMatchObject({
      title: 'Changed',
      rows: [],
    })
  })

  it('a document given a new address is not seeded again', async () => {
    await seedDocuments(payload, dir)
    for (const collection of ['pages', 'posts', 'products'] as const) {
      const { id } = (await payload.find({ collection })).docs[0]
      await payload.update({ collection, id, data: { slug: 'renamed' + collection } })
    }
    await expect(seedDocuments(payload, dir)).resolves.toEqual(nothing)
  })

  it('a copy of a seeded page does not stand in for the original', async () => {
    await seedDocuments(payload, dir)
    const { id } = (await payload.find({ collection: 'pages' })).docs[0]
    await payload.duplicate({ collection: 'pages', id })
    await payload.delete({ collection: 'pages', id })
    await expect(seedDocuments(payload, dir)).resolves.toEqual({ ...nothing, pages: 1 })
  })

  it('an address already used by hand, even in a draft, is left alone', async () => {
    const page = await payload.create({
      collection: 'pages',
      data: { title: 'By hand', slug: 'something' },
      draft: true,
    })
    await payload.update({
      collection: 'pages',
      id: page.id,
      data: { slug: 'seeded-page' },
      draft: true,
    })
    // Pages and posts share addresses.
    await payload.create({ collection: 'pages', data: { title: 'P', slug: 'blog/seeded-post' } })

    await expect(seedDocuments(payload, dir)).resolves.toEqual({
      ...nothing,
      forms: 1,
      products: 1,
    })
  })

  it('images are not uploaded twice', async () => {
    await seedDocuments(payload, dir)
    // Two files, however often they are used.
    expect(await mediaCount()).toBe(2)

    await payload.delete({ collection: 'pages', where: { id: { exists: true } } })
    await expect(seedDocuments(payload, dir)).resolves.toEqual({ ...nothing, pages: 1 })
    expect(await mediaCount()).toBe(2)
  })
})

describe('Committed content', () => {
  const files = (['pages', 'posts', 'products'] as const).flatMap((collection) => {
    const folder = path.join(contentDir, collection)
    if (!fs.existsSync(folder)) return []
    return fs.readdirSync(folder).map((name) => path.join(folder, name))
  })

  it('includes the first pages', () => {
    const names = files.map((file) => path.basename(file))
    expect(names).toEqual(expect.arrayContaining(['weddings.json', 'celebration-cakes.json']))
  })

  it.each(['childrens-corner', 'business-resources', 'cake-decoration-guides'])(
    'keeps only a members notice for %s, and does not import it',
    (slug) => {
      const page = fs.readFileSync(`src/seed/content/pages/${slug}.json`, 'utf8')
      expect(page).toContain('Membership Required')
      expect(page).not.toMatch(/"file"|\.pdf|youtu/)
      expect(isPaidPage(slug)).toBe(true)
    },
  )

  it('leaves out the old cake school page, and does not import it', () => {
    expect(fs.existsSync('src/seed/content/pages/cakeschool--sugarcoated-cake-school.json')).toBe(
      false,
    )
    expect(isRemovedPage('cakeschool/sugarcoated-cake-school')).toBe(true)
  })

  it('imports pages that are free', () => {
    expect(isPaidPage('recipes')).toBe(false)
  })

  it('holds nothing that is for sale', () => {
    const names = JSON.parse(fs.readFileSync('scripts/import/pictures.json', 'utf8'))
    for (const address of Object.values<string>(names)) {
      const url = new URL(address, 'https://sugarcoatedbylisa.ie/wp-content/uploads/').href
      // Pictures of the packs are shown in the shop; the documents are what is sold.
      if (url.endsWith('.pdf')) expect(isRestricted('corporate-enquiry', url), address).toBe(false)
    }
    for (const file of fs.readdirSync(imageDir).filter((name) => name.endsWith('.pdf'))) {
      expect(Object.keys(names)).toContain(file.slice(0, -4))
    }
  })

  it('every form a page asks for is there, and each one is used', () => {
    const forms = fs.readdirSync(path.join(contentDir, 'forms')).map((f) => path.parse(f).name)
    const used = files.flatMap((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(/"formKey": "([^"]+)"/g)].map((m) => m[1]),
    )
    expect([...new Set(used)].sort()).toEqual(forms.sort())
    for (const file of files) {
      // No page holds questions of its own: each form block only links.
      JSON.parse(fs.readFileSync(file, 'utf8'), (key, value) => {
        if (value?.blockType === 'form') {
          expect(value, file).toHaveProperty('form.formKey')
          expect(value, file).not.toHaveProperty('fields')
        }
        return value
      })
    }
  })

  it.each(files)('%s has its pictures and no leftovers of the old site', (file) => {
    const text = fs.readFileSync(file, 'utf8')
    expect(text).not.toMatch(/elementor|wp-content|sugarcoatedbylisa\.ie\//)
    JSON.parse(text, (key, value) => {
      // A button's file is an object that holds the name.
      if (key === 'file' && typeof value !== 'object')
        expect(fs.existsSync(path.join(imageDir, value)), value).toBe(true)
      if (key === 'alt') expect(value).toBeTruthy()
      return value
    })
  })
})
