import { expect, type Page, test } from '@playwright/test'

import { fakeStripe } from '../helpers/fakeStripe'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
const owner = { email: 'orders-e2e@example.com', password: 'test' }
const shot = (page: Page, name: string) =>
  process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

test.describe('Orders', () => {
  let stripe: Awaited<ReturnType<typeof fakeStripe>>
  test.beforeAll(async () => {
    stripe = await fakeStripe(4242)
    await seedTestUser(owner)
  })
  test.afterAll(async () => {
    stripe.close()
    await cleanupTestUser(owner)
  })

  test('from an enquiry to a paid order', async ({ page, browser }) => {
    test.setTimeout(180_000)
    // A customer writes through the form on the site.
    const outside = await browser.newContext()
    const visitor = await outside.newPage()
    await visitor.goto(`${url}/contact`, { waitUntil: 'networkidle' })
    const form = visitor.getByRole('main').locator('form')
    await form.getByRole('textbox', { name: /^Name/ }).fill('Aoife Murphy')
    await form.getByRole('textbox', { name: /^Email/ }).fill('aoife@example.com')
    await form.getByRole('textbox', { name: /^Message/ }).fill('A unicorn cake please')
    await form.locator('button[type=submit]').click()
    await expect(form.getByRole('status')).toContainText('Thank you')

    // Lisa connects Stripe.
    await login({ page, user: owner })
    await page.goto(`${url}/admin/globals/card-payments`)
    const key = page.getByLabel('Stripe secret key')
    await key.fill('sk_test_bad1234567890')
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await expect(page.getByText('Stripe does not accept that key')).toBeVisible()
    await key.fill('sk_test_good1234567890')
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await expect(page.getByText('Connected to Stripe')).toBeVisible()
    await shot(page, 'stripe')

    // She makes an order of the enquiry.
    await page.goto(`${url}/admin`)
    await page.getByRole('link', { name: /Aoife Murphy/ }).click()
    await expect(page.getByText('A unicorn cake please')).toBeVisible()
    await shot(page, 'enquiry')
    await page.getByRole('button', { name: 'Make an order' }).click()
    await page.waitForURL(/collections\/orders\/\d+/)
    const money = page.getByRole('region', { name: 'Payments' })
    await expect(money).toContainText('Not agreed')
    await page.locator('#field-title').fill('Unicorn cake')
    await page.locator('#field-price').fill('125')
    await page.locator('#field-deposit').fill('25')
    await page.locator('#action-save').click()
    await expect(money).toContainText('€25 to pay')
    await expect(money).toContainText('€125')
    const link = await page.getByLabel('Payment link for this customer').inputValue()
    expect(link).toMatch(/\/pay\/[\w-]{32}$/)
    await shot(page, 'order')

    // The customer pays the deposit from the link.
    await visitor.goto(link)
    await expect(visitor.getByRole('heading', { name: 'Hello Aoife' })).toBeVisible()
    const seen = await visitor.content()
    for (const hidden of ['aoife@example.com', 'Murphy', 'A unicorn cake please']) {
      expect(seen).not.toContain(hidden)
    }
    await expect(visitor.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
    await shot(visitor, 'pay')
    await visitor.getByRole('checkbox').check()
    await visitor.getByRole('button', { name: 'Pay the deposit, €25' }).click()
    await visitor.getByLabel('Email').fill('aoife@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    await expect(visitor.getByText('your payment has been received')).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Pay the rest, €100' })).toBeVisible()

    // The rest is paid in cash.
    await page.reload()
    await expect(money).toContainText('Card, on the website')
    await money.getByRole('button', { name: 'All €100' }).click()
    await money.getByRole('button', { name: 'Record it' }).click()
    await expect(money).toContainText('€100 paid: recorded.')
    await expect(money).toContainText('Nothing to pay')
    await visitor.goto(link)
    await expect(visitor.getByText('Everything is paid')).toBeVisible()

    // Card payments cannot be taken away, cash can.
    await expect(money.getByRole('button', { name: 'Remove' })).toHaveCount(1)

    // A new link stops the old one.
    page.on('dialog', (dialog) => dialog.accept())
    await money.getByRole('button', { name: 'Make a new link' }).click()
    await expect(money).toContainText('This is a new link')
    await visitor.goto(link)
    await expect(visitor.getByRole('heading', { name: 'no longer in use' })).toBeVisible()
    await outside.close()
  })

  test('what is due shows on the first screen, in the list and the calendar', async ({ page }) => {
    test.setTimeout(120_000)
    await login({ page, user: owner })
    const post = async (path: string, data: object) =>
      (await (await page.request.post(`${url}/api/${path}`, { data })).json()).doc.id as number
    const on = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) + 'T12:00:00.000Z'
    const add = async (name: string, title: string, days: number, more: object = {}) => {
      const customer = await post('customers', { name })
      return post('orders', { customer, title, dueDate: on(days), price: 100, ...more })
    }
    const paid = await add('John Kelly', 'Two toppers', 0, { kind: 'product', dueTime: '4pm' })
    await post('payments', { order: paid, amount: 100, how: 'bank', date: on(0) })
    await add('Mary Daly', 'Birthday cake', -2, { deposit: 0 })
    await add('Sean Walsh', 'Three-tier cake', 5, { kind: 'wedding', handover: 'deliver' })
    await add('Ciara Power', 'Unicorn party', 40, { kind: 'party' })

    await page.goto(`${url}/admin`)
    const group = (name: string) =>
      page.locator('.order-group', { has: page.getByRole('heading', { name }) })
    await expect(group('Today')).toContainText('John Kelly')
    await expect(group('Today')).toContainText('Paid')
    await expect(group('Late')).toContainText('€100 owed, late')
    await expect(group('Next 7 days')).toContainText('Sean Walsh')
    await expect(group('Waiting for a deposit')).toContainText('€50 deposit not paid')
    await shot(page, 'today')

    await page.getByRole('link', { name: 'All orders', exact: true }).click()
    await page.getByRole('link', { name: 'Deposit not paid', exact: true }).click()
    await expect(page.getByText('Ciara Power')).toBeVisible()
    await expect(page.getByText('Mary Daly')).toHaveCount(0)
    await page.getByRole('searchbox', { name: 'Find an order' }).fill('mary')
    await page.getByRole('button', { name: 'Find', exact: true }).click()
    await expect(page.getByText('Mary Daly')).toBeVisible()
    await expect(page.getByText('Ciara Power')).toHaveCount(0)
    await shot(page, 'list')

    await page.getByRole('link', { name: 'Calendar' }).click()
    await expect(page.locator('.order-calendar .today')).toContainText('John Kelly')
    await shot(page, 'calendar')

    await page.setViewportSize({ width: 390, height: 844 })
    for (const path of [
      '',
      '/collections/orders',
      '/collections/orders?show=calendar',
      `/collections/orders/${paid}`,
    ]) {
      await page.goto(`${url}/admin${path}`)
      await expect(page.locator('.orders-today, .orders-page, .order-sums').first()).toBeVisible()
      const wide = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      await expect.poll(wide, path).toBeLessThanOrEqual(1)
      await shot(page, `phone${path.replace(/\W/g, '-')}`)
    }
  })

  test('strangers see no orders, and the old deposits are gone', async ({ request, page }) => {
    for (const path of [
      'orders',
      'customers',
      'payments',
      'form-entries',
      'globals/card-payments',
    ]) {
      expect((await request.get(`${url}/api/${path}`)).status(), path).toBe(403)
    }
    expect((await request.get(`${url}/api/orders/1/money`)).status()).toBe(401)
    await page.goto(`${url}/product/wedding-cake-deposit-link`)
    await expect(page).toHaveURL(/\/weddings$/)
    await expect(page.getByRole('link', { name: /pay deposit/i })).toHaveCount(0)
  })
})
