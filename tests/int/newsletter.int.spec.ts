// @vitest-environment node
import fs from 'fs/promises'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as picture } from '@/app/api/newsletter/picture/route'
import { GET as seen } from '@/app/api/newsletter/seen/route'
import { POST as signUp } from '@/app/api/newsletter/route'
import { GET as look, POST as stop } from '@/app/api/newsletter/stop/route'
import {
  newsletterPage,
  newsletterReaders,
  newsletterStatus,
  retryNewsletter,
  sendNewsletters,
  startNewsletter,
  testNewsletter,
} from '@/lib/newsletters'
import { seedTypes } from '@/lib/productTypes'
import { setTag, startingTags } from '@/lib/tags'
import { readSigned, signed } from '@/lib/signed'
import config from '@/payload.config'
import type { Newsletter } from '@/payload-types'

let payload: Payload
const all = { id: { exists: true } }
const site = 'https://example.ie'

const words = (...children: object[]) => ({
  blockType: 'richText',
  content: { root: { type: 'root', children: [{ type: 'paragraph', children }] } },
})
const text = (value: string, format = 0) => ({ type: 'text', text: value, format })
const row = (...blocks: object[]) => ({ columns: [{ blocks }] })
const make = (rows: object[], data: Partial<Newsletter> = {}) =>
  payload.create({
    collection: 'newsletters',
    data: { title: 'News', rows, ...data } as Newsletter,
  })
const people = async (...names: string[]) => {
  for (const name of names) {
    await payload.create({
      collection: 'customers',
      data: { name, email: `${name}@example.com`, newsletter: true },
    })
  }
}

type Email = { to: string; html: string; text: string; headers: Record<string, string> }
let sent: Email[]
let deliver: (email: Email) => void

const clear = async () => {
  for (const collection of [
    'newsletters',
    'newsletter-sends',
    'orders',
    'customers',
    'tags',
  ] as const) {
    await payload.delete({ collection, where: all })
  }
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
})
beforeEach(async () => {
  await clear()
  sent = []
  deliver = () => {}
  vi.stubEnv('SMTP_HOST', 'smtp.example.ie')
  vi.stubEnv('NEXT_PUBLIC_URL', site)
  vi.spyOn(payload, 'sendEmail').mockImplementation(async (email) => {
    deliver(email as Email)
    sent.push(email as Email)
  })
  vi.spyOn(payload.logger, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
afterAll(clear)

/** Presses send, and waits until the site is done with it. */
const send = async (id: number) => {
  await startNewsletter(payload, id)
  await settled()
}
const settled = async () => {
  let last = -1
  await vi.waitFor(
    async () => {
      const { totalDocs } = await payload.count({ collection: 'newsletter-sends' })
      const { docs } = await payload.find({ collection: 'newsletters', depth: 0 })
      const busy = docs.some(({ state, problem }) => state === 'sending' && !problem)
      const same = totalDocs === last
      last = totalDocs
      if (busy && !(same && totalDocs)) throw new Error('still sending')
    },
    { timeout: 8000, interval: 300 },
  )
}

const post = (email: unknown, more = {}) =>
  signUp(
    new Request(`${site}/api/newsletter`, {
      method: 'POST',
      headers: { 'x-forwarded-for': String(Math.random()) },
      body: JSON.stringify({ email, ...more }),
    }),
  )

describe('Signing up', () => {
  it('makes a customer, or ticks the one there is', async () => {
    const known = await payload.create({
      collection: 'customers',
      data: { name: 'Aoife', email: 'aoife@example.com' },
    })
    expect(known.newsletter).toBeFalsy()
    expect((await post(' Aoife@Example.com ')).status).toBe(200)
    expect((await post('new@example.com')).status).toBe(200)
    expect((await post('new@example.com')).status).toBe(200)
    const { docs } = await payload.find({ collection: 'customers', sort: 'id' })
    expect(docs.map((c) => [c.name, c.newsletter, Boolean(c.newsletterSince)])).toEqual([
      ['Aoife', true, true],
      ['new@example.com', true, true],
    ])
  })

  it('takes no nonsense, and nothing from programs', async () => {
    for (const wrong of ['', 'nobody', 'a@b', 'a b@example.com', 5, null]) {
      expect((await post(wrong)).status).toBe(400)
    }
    expect((await post('bot@example.com', { website: 'x' })).status).toBe(200)
    expect((await payload.count({ collection: 'customers' })).totalDocs).toBe(0)
  })
})

describe('How it looks', () => {
  it('holds words, links, buttons and columns, with full addresses', async () => {
    const link = (url: string, name: string) => ({
      type: 'link',
      fields: { linkType: 'custom', url },
      children: [text(name)],
    })
    const { id } = await make([
      row(
        words(text('Bold <b>', 1), link('/contact', 'write'), link('javascript:x', 'bad')),
        { blockType: 'button', label: 'Shop & more', href: 'shop' },
        { blockType: 'button', label: 'Nowhere' },
      ),
      { background: 'plum', columns: [{ width: 'half', blocks: [words(text('Left'))] }, { width: 'half', blocks: [words(text('Right'))] }] }, // prettier-ignore
    ])
    const html = await newsletterPage(payload, id)
    expect(html).toContain('<strong>Bold &lt;b&gt;</strong>')
    expect(html).toContain(`href="${site}/contact"`)
    expect(html).toContain(`href="${site}/shop"`)
    expect(html).toContain('Shop &amp; more')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('Nowhere')
    expect(html.match(/class="column" width="286"/g)).toHaveLength(2)
    expect(html).toContain(`${site}/newsletter/stop?`)
    expect(html).not.toContain('%%')
  })

  it('has pictures trimmed and made smaller, only as the site asked for', async () => {
    const media = await payload.create({
      collection: 'media',
      data: { alt: 'A "cake"' },
      file: {
        name: 'newsletter-test.png',
        mimetype: 'image/png',
        size: 1,
        data: await sharp({ create: { width: 2000, height: 1000, channels: 3, background: 'red' } })
          .png()
          .toBuffer(),
      },
    })
    const images = [{ image: media.id, crop: '0,50,0,0', href: '/cakes' }]
    const { id } = await make([row({ blockType: 'gallery', images, width: 'small' })])
    const html = await newsletterPage(payload, id)
    expect(html).toContain('alt="A &quot;cake&quot;"')
    const address = html.match(/src="([^"]+picture[^"]+)"/)![1].replace(/&amp;/g, '&')
    const answer = await picture(new Request(address))
    const made = await sharp(Buffer.from(await answer.arrayBuffer())).metadata()
    expect([made.format, made.width, made.height]).toEqual(['jpeg', 400, 400])
    const wider = await picture(new Request(address.replace('width=400', 'width=1900')))
    expect(wider.status).toBe(404)
    await payload.delete({ collection: 'media', id: media.id })
    expect((await picture(new Request(address))).status).toBe(404)
    await fs.rm(`media/${media.filename}`, { force: true })
  })
})

describe('Sending', () => {
  it('goes once to everyone who signed up, each with their own way to stop', async () => {
    await people('one', 'two', 'three')
    await payload.create({ collection: 'customers', data: { name: 'No', email: 'no@example.com' } })
    await payload.create({ collection: 'customers', data: { name: 'Blank', newsletter: true } })
    const { id } = await make([row(words(text('Hello')))])
    await send(id)
    expect(sent.map(({ to }) => to)).toEqual([
      'one@example.com',
      'two@example.com',
      'three@example.com',
    ])
    expect(await newsletterStatus(payload, id)).toMatchObject({ state: 'sent', sent: 3, people: 3 })
    expect(sent[0].text).toContain('Hello')

    // Not again, whatever is tried.
    await expect(startNewsletter(payload, id)).rejects.toThrow('already sent')
    await sendNewsletters(payload)
    expect(sent).toHaveLength(3)

    // Only looking at the address changes nothing.
    const address = sent[1].headers['List-Unsubscribe'].slice(1, -1)
    expect((await look(new Request(address))).headers.get('location')).toMatch(
      /^\/newsletter\/stop/,
    )
    const wanting = () =>
      payload.count({ collection: 'customers', where: { newsletter: { equals: true } } })
    expect((await wanting()).totalDocs).toBe(4)
    const body = new URLSearchParams({ 'List-Unsubscribe': 'One-Click' })
    expect((await stop(new Request(address, { method: 'POST', body }))).status).toBe(200)
    expect((await wanting()).totalDocs).toBe(3)
    const other = address.replace(/person=\d+/, 'person=1')
    expect((await stop(new Request(other, { method: 'POST' }))).status).toBe(400)
    expect(readSigned(`?${signed({ person: 5 })}`)).toEqual({ person: '5' })

    // One made from it starts afresh, and what was sent stays as it was.
    const again = await payload.duplicate({ collection: 'newsletters', id })
    expect(again).toMatchObject({ state: 'draft', sentAt: null })
    const user = { id: 1, collection: 'users' } as never
    const change = { collection: 'newsletters', data: { title: 'Other' }, user } as const
    await expect(payload.update({ ...change, id, overrideAccess: false })).rejects.toThrow()
    await payload.update({ ...change, id: again.id, overrideAccess: false })
    const cheat = {
      ...change,
      id: again.id,
      data: { state: 'sent' },
      overrideAccess: false,
    } as const
    expect((await payload.update(cheat)).state).toBe('draft')
  })

  it('takes a rest after so many an hour, and goes on by itself', async () => {
    vi.stubEnv('NEWSLETTER_PER_HOUR', '2')
    await people('one', 'two', 'three')
    const { id } = await make([row(words(text('Hello')))])
    await send(id)
    expect(sent).toHaveLength(2)
    await sendNewsletters(payload)
    expect(sent).toHaveLength(2)
    vi.stubEnv('NEWSLETTER_PER_HOUR', '9')
    await sendNewsletters(payload)
    expect(sent.map(({ to }) => to.split('@')[0])).toEqual(['one', 'two', 'three'])
    expect((await newsletterStatus(payload, id)).state).toBe('sent')
  })

  it('goes on past a bad address, and stops while the account does not work', async () => {
    await people('one', 'bad', 'three')
    deliver = ({ to }) => {
      if (to.startsWith('bad')) {
        throw Object.assign(new Error('no'), { code: 'EENVELOPE', responseCode: 550 })
      }
    }
    const first = await make([row(words(text('Hello')))])
    await send(first.id)
    expect(await newsletterStatus(payload, first.id)).toMatchObject({
      ...{ state: 'sent', sent: 2, failed: 1 },
    })
    deliver = () => {}
    await retryNewsletter(payload, first.id)
    await settled()
    expect(sent.map(({ to }) => to.split('@')[0])).toEqual(['one', 'three', 'bad'])

    deliver = () => {
      throw Object.assign(new Error('down'), { code: 'ECONNECTION' })
    }
    const second = await make([row(words(text('Hello')))])
    await send(second.id)
    const status = await newsletterStatus(payload, second.id)
    expect(status).toMatchObject({ state: 'sending', sent: 0, failed: 0 })
    expect(status.problem).toContain('tries again')
    deliver = () => {}
    await sendNewsletters(payload)
    expect(await newsletterStatus(payload, second.id)).toMatchObject({
      ...{ state: 'sent', sent: 3, problem: null },
    })
  })

  it('is not sent when it is empty, for nobody, or from a site that is not online', async () => {
    const empty = await make([row()])
    await expect(startNewsletter(payload, empty.id)).rejects.toThrow('Nobody')
    await people('one')
    await expect(startNewsletter(payload, empty.id)).rejects.toThrow('nothing in it')
    const { id } = await make([row(words(text('Hello')))])
    vi.stubEnv('NEXT_PUBLIC_URL', 'http://localhost:3000')
    await expect(startNewsletter(payload, id)).rejects.toThrow('only on your computer')
    vi.stubEnv('SMTP_HOST', '')
    await expect(startNewsletter(payload, id)).rejects.toThrow('no email account')
    await expect(testNewsletter(payload, id)).rejects.toThrow('no email account')
    expect(sent).toHaveLength(0)
  })

  it('goes to some tags only, once each, and never to who did not sign up', async () => {
    const tag = async (name: string) =>
      (await payload.create({ collection: 'tags', data: { name } })).id
    const [a, b, unused] = [await tag('A'), await tag('B'), await tag('Unused')]
    const person = (name: string, tags: number[], newsletter = true) =>
      payload.create({
        collection: 'customers',
        data: { name, email: `${name}@example.com`, newsletter, tags },
      })
    await person('both', [a, b])
    await person('onlyb', [b])
    await person('none', [])
    await person('unsigned', [a], false)
    const rows = [row(words(text('Hello')))]
    // For tags, but with none chosen or none with people, is nobody. Never everyone.
    for (const tags of [[], [unused]]) {
      const { id } = await make(rows, { audience: 'tags', tags })
      await expect(startNewsletter(payload, id)).rejects.toThrow('Nobody with these tags')
    }
    const { id } = await make(rows, { audience: 'tags', tags: [a, b] })
    expect((await newsletterStatus(payload, id)).people).toBe(2)
    // One whose tags are deleted is for nobody either.
    const gone = await make(rows, { audience: 'tags', tags: [unused] })
    await payload.delete({ collection: 'tags', id: unused })
    expect((await newsletterStatus(payload, gone.id)).people).toBe(0)
    await send(id)
    expect(sent.map(({ to }) => to.split('@')[0])).toEqual(['both', 'onlyb'])
  })

  it('knows who opened it, but only from the email itself', async () => {
    await people('one', 'two')
    const { id } = await make([row(words(text('Hello')))])
    expect(await newsletterPage(payload, id)).not.toMatch(/\/seen|%%/)
    await send(id)
    const address = (n: number) =>
      sent[n].html.match(/src="([^"]+\/seen[^"]+)"/)![1].replace(/&amp;/g, '&')
    const first = await seen(new Request(address(1)))
    expect(first.headers.get('content-type')).toBe('image/gif')
    const [reader] = await newsletterReaders(payload, id)
    expect(reader).toMatchObject({ name: 'two', openedAt: expect.any(String) })
    // Opening it again keeps the first time, and an address that was changed does nothing.
    await seen(new Request(address(1)))
    await seen(new Request(address(0).replace('key=', 'key=0')))
    expect((await newsletterReaders(payload, id))[0].openedAt).toBe(reader.openedAt)
    expect(await newsletterStatus(payload, id)).toMatchObject({ sent: 2, seen: 1 })
    // Someone who is deleted leaves only a number.
    await payload.delete({ collection: 'customers', id: reader.id! })
    expect((await newsletterReaders(payload, id))[0].name).toBe('Someone since deleted')
  })
})

describe('Tags', () => {
  it('are given by themselves to who has such an order, before and after', async () => {
    await seedTypes(payload)
    const person = async (name: string) =>
      (await payload.create({ collection: 'customers', data: { name } })).id
    const [early, late, cancelled, cake] = [
      await person('Early'),
      await person('Late'),
      await person('Cancelled'),
      await person('Cake'),
    ]
    const book = (customer: number, more: object = {}) =>
      payload.create({
        collection: 'orders',
        data: { title: 'Class', kind: 'class', customer, price: 5, ...more },
      })
    await book(early)
    await book(cancelled, { progress: 'cancelled' })
    await startingTags(payload)
    expect(await startingTags(payload)).toBe(0)
    const { docs } = await payload.find({ collection: 'tags', sort: 'name' })
    expect(docs.map(({ name }) => name)).toEqual(['Members', 'Workshops'])
    const [members, workshops] = docs
    await setTag(payload, late, members.id, true)
    const order = await book(late)
    await book(cake, { kind: 'cake' })

    const has = async (id: number) =>
      ((await payload.findByID({ collection: 'customers', id, depth: 1 })).tags ?? []).map((tag) =>
        typeof tag === 'object' ? tag.name : tag,
      )
    expect(await has(early)).toEqual(['Workshops'])
    expect(await has(late)).toEqual(['Members', 'Workshops'])
    expect(await has(cancelled)).toEqual([])
    expect(await has(cake)).toEqual([])
    // Taken away by hand, it stays away while the same order goes on.
    await setTag(payload, late, workshops.id, false)
    await payload.update({ collection: 'orders', id: order.id, data: { progress: 'finished' } })
    expect(await has(late)).toEqual(['Members'])
  })
})
