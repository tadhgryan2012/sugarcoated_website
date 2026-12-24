import http from 'http'

/** The parts of a payment page that the site reads. */
export type FakeSession = {
  id: string
  status: 'open' | 'complete' | 'expired'
  payment_status: 'unpaid' | 'paid'
  amount_total: number
  created: number
  url: string | null
  metadata: Record<string, string>
  success_url: string
  customer_details: { email: string; name: string } | null
}

/** Stands in for Stripe: makes payment pages, and takes pretend payments on them. */
export async function fakeStripe(port = 0) {
  const sessions = new Map<string, FakeSession>()
  const repeated = new Map<string, string>()
  const state = { down: false }

  const pay = (id: string, email = 'payer@example.com', name = 'Pat Payer') => {
    const session = sessions.get(id)!
    if (session.status !== 'open') throw new Error(`The page is ${session.status}`)
    Object.assign(session, {
      status: 'complete',
      payment_status: 'paid',
      url: null,
      customer_details: { email, name },
    })
    return session
  }

  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const form = new URLSearchParams(raw)
    const send = (status: number, body: object) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const { pathname } = new URL(req.url!, 'http://fake')
    const [, first, , , id, action] = pathname.split('/')
    const { port: at } = server.address() as { port: number }

    if (first === 'page') {
      const session = sessions.get(pathname.split('/')[2])!
      if (req.method === 'POST') {
        pay(session.id, form.get('email')!)
        res.writeHead(303, { location: session.success_url }).end()
        return
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(
        session.status === 'open'
          ? `<h1>€${session.amount_total / 100}</h1><form method="post"><label>Email <input name="email"></label><button>Pay</button></form>`
          : '<h1>This page has expired</h1>',
      )
      return
    }
    if (state.down) return void req.socket.destroy()
    if (!/^Bearer [sr]k_test_good/.test(req.headers.authorization ?? '')) {
      return send(401, { error: { type: 'invalid_request_error', message: 'Invalid API Key' } })
    }
    if (pathname === '/v1/checkout/sessions' && req.method === 'POST') {
      const key = String(req.headers['idempotency-key'] ?? '')
      if (repeated.has(key)) return send(200, sessions.get(repeated.get(key)!)!)
      const made = `cs_test_${sessions.size + 1}_${Math.random().toString(36).slice(2)}`
      if (key) repeated.set(key, made)
      const session: FakeSession = {
        id: made,
        status: 'open',
        payment_status: 'unpaid',
        amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
        created: Math.floor(Date.now() / 1000),
        url: `http://localhost:${at}/page/${made}`,
        metadata: Object.fromEntries(
          [...form].flatMap(([k, v]) => {
            const name = k.match(/^metadata\[(.+)\]$/)?.[1]
            return name ? [[name, v]] : []
          }),
        ),
        success_url: form.get('success_url')!,
        customer_details: null,
      }
      sessions.set(made, session)
      return send(200, session)
    }
    if (pathname === '/v1/checkout/sessions') return send(200, { object: 'list', data: [] })
    const session = sessions.get(id)
    if (!session) {
      return send(404, { error: { type: 'invalid_request_error', code: 'resource_missing' } })
    }
    if (action === 'expire' && session.status !== 'open') {
      return send(400, { error: { type: 'invalid_request_error', message: 'Not open' } })
    }
    if (action === 'expire') Object.assign(session, { status: 'expired', url: null })
    return send(200, session)
  })
  await new Promise<void>((done) => server.listen(port, done))
  const address = `http://localhost:${(server.address() as { port: number }).port}`
  return { address, sessions, pay, state, close: () => server.close() }
}
