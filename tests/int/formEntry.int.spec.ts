// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { POST } from '@/app/api/form-entry/route'
import { takeEntry } from '@/lib/formEntry'
import { orderFromEnquiry } from '@/lib/makeOrder'
import { askForPhotos, oldQuestion } from '@/upgrade/photos'
import config from '@/payload.config'

let payload: Payload
let form: number

describe('Form entries', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const made = await payload.create({
      collection: 'forms',
      data: {
        title: 'Entry test',
        fields: [
          { label: 'Name', type: 'name', required: true },
          { label: 'Email', type: 'email' },
          { label: 'Flavour', type: 'select', options: 'Vanilla\nLemon' },
          { label: 'Extras', type: 'checkboxes', options: 'Candles\nBox' },
          { label: 'Photos', type: 'photos' },
        ],
      },
    })
    form = made.id
  })

  afterAll(async () => {
    await payload.delete({ collection: 'form-entries', where: { form: { equals: 'Entry test' } } })
    await payload.delete({ collection: 'forms', id: form })
    await payload.updateGlobal({ slug: 'form-settings', data: { sendTo: null } })
  })

  const answers = {
    '0': ['Ann', 'Byrne'],
    '1': 'ann@example.ie',
    '2': 'Chocolate',
    '3': ['Box', 'Nonsense'],
  }
  const entry = async (given: Record<string, unknown>) =>
    payload.findByID({ collection: 'form-entries', id: await takeEntry(payload, form, given) })

  it('keeps what was asked, and drops choices that were not offered', async () => {
    const kept = await entry(answers)
    expect(kept.summary).toBe('Ann Byrne')
    expect(kept.answers?.map((a) => a.answer)).toEqual([
      ...['Ann Byrne', 'ann@example.ie', '', 'Box', ''],
    ])
    expect(kept.emailed).toBe(false)
  })

  it('refuses a missing answer and a bad email address', async () => {
    await expect(takeEntry(payload, form, {})).rejects.toThrow('Please answer "Name"')
    await expect(takeEntry(payload, form, { ...answers, '1': 'ann' })).rejects.toThrow(
      'check the email',
    )
    await expect(takeEntry(payload, 999999, answers)).rejects.toThrow('no longer there')
  })

  it('emails the chosen address, and keeps the entry if that fails', async () => {
    await payload.updateGlobal({ slug: 'form-settings', data: { sendTo: 'owner@example.ie' } })
    vi.stubEnv('SMTP_HOST', 'smtp.example.ie')
    const send = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)

    expect((await entry(answers)).emailed).toBe(true)
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'owner@example.ie',
        replyTo: 'ann@example.ie',
        subject: 'Entry test: Ann Byrne',
      }),
    )

    send.mockRejectedValueOnce(new Error('down'))
    expect((await entry(answers)).emailed).toBe(false)
    send.mockRestore()
    vi.unstubAllEnvs()
  })

  describe('photos', () => {
    let photo: Buffer
    const jpg = (name = 'cake.jpg') => new File([new Uint8Array(photo)], name)
    const kept = async () => (await payload.count({ collection: 'private-files' })).totalDocs
    const withPhotos = (...files: File[]) => takeEntry(payload, form, answers, { '4': files })
    beforeAll(async () => {
      photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#d8acac' } })
        .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '52/1 22/1 0/1' } })
        .jpeg()
        .toBuffer()
      expect((await sharp(photo).metadata()).exif).toBeTruthy()
    })

    it('are kept privately, sent with the email, and go to the order', async () => {
      await payload.updateGlobal({ slug: 'form-settings', data: { sendTo: 'owner@example.ie' } })
      vi.stubEnv('SMTP_HOST', 'smtp.example.ie')
      const send = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)
      const id = await withPhotos(jpg(), jpg('../../evil.html'))
      const { attachments, text } = send.mock.calls[0][0] as {
        attachments: { content: Buffer; filename: string }[]
        text: string
      }
      send.mockRestore()
      vi.unstubAllEnvs()
      expect(text).toContain('Photos\n2 photos')
      expect(attachments).toHaveLength(2)
      // Nothing about where it was taken.
      expect((await sharp(attachments[0].content).metadata()).exif).toBeUndefined()

      const { pictures } = await payload.findByID({ collection: 'form-entries', id, depth: 1 })
      for (const file of pictures!) {
        expect(file).toMatchObject({ mimeType: 'image/jpeg' })
        expect((file as { filename: string }).filename).toMatch(/^customer-\w+\.jpg$/)
      }
      await expect(
        payload.find({ collection: 'private-files', overrideAccess: false }),
      ).rejects.toThrow('not allowed')

      const order = await orderFromEnquiry(payload, id)
      const before = await kept()
      await payload.delete({ collection: 'form-entries', id })
      // The order still has them.
      expect(await kept()).toBe(before)
      const made = await payload.findByID({ collection: 'orders', id: order, depth: 0 })
      expect(made.pictures).toHaveLength(2)
      await payload.delete({ collection: 'customers', id: made.customer as number })
      expect(await kept()).toBe(before - 2)
      await payload.delete({ collection: 'orders', id: order })
    })

    it('go with an enquiry that is deleted', async () => {
      const before = await kept()
      const id = await withPhotos(jpg())
      expect(await kept()).toBe(before + 1)
      await payload.delete({ collection: 'form-entries', id })
      expect(await kept()).toBe(before)
    })

    it('are refused when they are not photos or too many, and then nothing is kept', async () => {
      const before = await kept()
      const page = new File(['<script>'], 'page.jpg')
      await expect(withPhotos(jpg(), page)).rejects.toThrow('"page.jpg" is not a photo')
      await expect(withPhotos(...Array(6).fill(jpg()))).rejects.toThrow('no more than 5')
      expect(await kept()).toBe(before)
    })

    it('come through the address the page sends to', async () => {
      const send = (size?: string) => {
        const body = new FormData()
        body.set('entry', JSON.stringify({ form, answers }))
        body.append('photo-4', jpg())
        // For a question that does not ask for photos.
        body.append('photo-1', jpg())
        return POST(
          new Request('http://localhost/api/form-entry', {
            method: 'POST',
            body,
            headers: size ? { 'content-length': size } : {},
          }),
        )
      }
      expect((await send()).status).toBe(413)
      expect((await send(String(500 * 1024 * 1024))).status).toBe(413)
      expect((await send('2000')).status).toBe(200)
      const { docs } = await payload.find({
        collection: 'form-entries',
        where: { form: { equals: 'Entry test' } },
        limit: 1,
        depth: 0,
      })
      expect(docs[0].pictures).toHaveLength(1)
    })

    it('are asked for where only a link to one could be given', async () => {
      const old = { label: oldQuestion, type: 'text', required: true } as const
      const { id } = await payload.create({
        collection: 'forms',
        data: { title: 'Old', fields: [{ label: 'Style', type: 'text' }, old] },
      })
      await askForPhotos(payload)
      const { fields } = await payload.findByID({ collection: 'forms', id })
      expect(fields).toMatchObject([
        { label: 'Style', type: 'text' },
        { label: 'Photos for reference', type: 'photos', required: false },
      ])
      await payload.delete({ collection: 'forms', id })
    })
  })

  it('only someone signed in can see entries, and nobody can make one directly', async () => {
    await expect(
      payload.find({ collection: 'form-entries', overrideAccess: false }),
    ).rejects.toThrow('not allowed')
    await expect(
      payload.create({ collection: 'form-entries', data: {}, overrideAccess: false }),
    ).rejects.toThrow('not allowed')
    await expect(
      payload.findGlobal({ slug: 'form-settings', overrideAccess: false }),
    ).rejects.toThrow('not allowed')
  })
})
