import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { takeEntry } from '@/lib/formEntry'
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
    expect(kept.answers?.map((a) => a.answer)).toEqual(['Ann Byrne', 'ann@example.ie', '', 'Box'])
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
