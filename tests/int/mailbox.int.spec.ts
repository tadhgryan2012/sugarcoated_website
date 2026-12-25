// @vitest-environment node
import { createServer, type Server } from 'net'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { exampleEmail } from '@/lib/customerEmails'
import { canEmail, connectMailbox, disconnectMailbox, mailbox } from '@/lib/mailbox'
import config from '@/payload.config'

let payload: Payload
let server: Server
let port: number
const arrived: string[] = []

/** A mail server that accepts one password, and refuses one address. */
beforeAll(async () => {
  payload = await getPayload({ config: await config })
  vi.stubEnv('SMTP_HOST', '')
  await disconnectMailbox(payload)
  server = createServer((socket) => {
    let reading = false
    let got = ''
    socket.on('error', () => {})
    socket.write('220 hello\r\n')
    socket.on('data', (part) => {
      got += part
      for (;;) {
        const end = reading ? '\r\n.\r\n' : '\r\n'
        const at = got.indexOf(end)
        if (at < 0) return
        const line = got.slice(0, at)
        got = got.slice(at + end.length)
        if (reading) {
          arrived.push(line)
          reading = false
          socket.write('250 ok\r\n')
        } else if (/^EHLO/i.test(line)) socket.write('250-hello\r\n250 AUTH PLAIN\r\n')
        else if (/^AUTH PLAIN/i.test(line)) {
          const [, , pass] = Buffer.from(line.split(' ')[2], 'base64').toString().split('\0')
          socket.write(pass === 'right one' ? '235 ok\r\n' : '535 no\r\n')
        } else if (/^MAIL.*refused/i.test(line)) socket.write('550 not yours\r\n')
        else if (/^DATA/i.test(line)) {
          reading = true
          socket.write('354 go\r\n')
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
        else socket.write('250 ok\r\n')
      }
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as { port: number }).port
})

afterAll(async () => {
  await disconnectMailbox(payload)
  await payload.updateGlobal({ slug: 'form-settings', data: { sendTo: null } })
  vi.unstubAllEnvs()
  server.close()
})

it('keeps an account only if an email can be sent from it, and uses it at once', async () => {
  const good = { address: 'lisa@example.ie', password: 'right one', server: `127.0.0.1:${port}` }
  const refusals: [object, string][] = [
    [{ address: 'lisa' }, 'check the email address'],
    [{ server: '' }, 'outgoing mail server'],
    [{ server: 'https://mail.example.ie/' }, 'outgoing mail server'],
    [{ password: '' }, 'fill in the password'],
    [{ password: 'wrong' }, 'did not accept that address and password'],
    [{ address: 'refused@example.ie' }, 'would not send from that address'],
    [{ server: '127.0.0.1:1' }, 'could not be reached'],
  ]
  for (const [change, answer] of refusals) {
    expect(await connectMailbox(payload, { ...good, ...change })).toContain(answer)
  }
  expect(await canEmail(payload)).toBe(false)
  expect(await exampleEmail(payload, 'receipt')).toContain('no email account')

  expect(await connectMailbox(payload, good)).toBeNull()
  expect(arrived).toHaveLength(1)
  expect(arrived[0]).toContain('To: lisa@example.ie')

  // Nobody sees the password again, and saving the form leaves the account as it was.
  const { docs } = await payload.find({ collection: 'users', limit: 1 })
  const user = docs[0] ?? ({ id: 1, collection: 'users' } as never)
  await payload.updateGlobal({
    slug: 'form-settings',
    data: { sendTo: 'owner@example.ie', mailServer: 'evil.example', mailPassword: null },
    overrideAccess: false,
    user,
  })
  const seen = await payload.findGlobal({ slug: 'form-settings', overrideAccess: false, user })
  expect(seen).not.toHaveProperty('mailPassword')
  const kept = await payload.findGlobal({ slug: 'form-settings' })
  expect(kept.mailPassword).not.toContain('right one')
  expect(await mailbox(payload)).toEqual({
    ...{ host: '127.0.0.1', port, user: good.address, pass: good.password },
    address: good.address,
  })

  expect(await exampleEmail(payload, 'receipt')).toBe('Sent to owner@example.ie.')
  expect(arrived[1]).toContain('From: Sugarcoated by Lisa website <lisa@example.ie>')

  // It goes before the one in the settings file, which is used again after it.
  vi.stubEnv('SMTP_HOST', 'smtp.example.ie')
  vi.stubEnv('EMAIL_FROM', 'file@example.ie')
  expect((await mailbox(payload))?.address).toBe(good.address)
  await disconnectMailbox(payload)
  expect((await mailbox(payload))?.address).toBe('file@example.ie')
})
