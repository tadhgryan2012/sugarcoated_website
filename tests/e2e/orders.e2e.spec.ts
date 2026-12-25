import { expect, type Page, test } from '@playwright/test'

import { fakeStripe } from '../helpers/fakeStripe'
import { login } from '../helpers/login'
import { pick } from '../helpers/pick'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
const owner = { email: 'orders-e2e@example.com', password: 'test' }
const shot = (page: Page, name: string) =>
  process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

test.describe('Orders', () => {
  test.use({ actionTimeout: 20_000 })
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
    await page.request.post(`${url}/api/globals/card-payments/disconnect`)
    const found = await page.request.get(
      `${url}/api/products?where[slug][equals]=digital-gift-card`,
    )
    await page.goto(`${url}/admin/collections/products/${(await found.json()).docs[0].id}`)
    await expect(page.locator('.product-state')).toContainText('until you connect Stripe')
    await page.locator('.product-state').getByRole('link', { name: 'Card payments' }).click()
    await page.waitForURL(/globals\/card-payments/)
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

  test('days off and the hours of a week are set, and an order counts in them', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await login({ page, user: owner })
    const settings = `${url}/api/globals/working-hours`
    const reset = () => page.request.post(settings, { data: { hours: 48, plan: {} } })
    await reset()
    const now = new Date()
    const later = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 10))
    const monday = new Date(later.getTime() - ((later.getUTCDay() + 6) % 7) * 86_400_000)
    const on = (days: number) => new Date(monday.getTime() + days * 86_400_000)
    const iso = (days: number) => on(days).toISOString().slice(0, 10)
    const made = await page.request.post(`${url}/api/orders`, {
      data: { title: 'E2E tall cake', dueDate: `${iso(5)}T12:00:00.000Z`, hours: 10 },
    })
    const { id } = (await made.json()).doc

    await page.goto(`${url}/admin`)
    await page
      .locator('.menu-cards')
      .getByRole('link', { name: /^Working hours/ })
      .click()
    const plan = page.locator('.work-plan')
    await plan.getByRole('button', { name: 'Later' }).click()
    const week = plan.locator('.work-week').filter({ hasText: '10 hours booked' })
    await expect(week).toContainText('1 due')
    await week.getByRole('spinbutton').fill('12')
    await week.getByRole('button').nth(6).click()
    await expect(week.getByRole('button').nth(6)).toContainText('Off')
    await shot(page, 'hours')
    await page.locator('#action-save').click()
    const saved = async () => (await (await page.request.get(settings)).json()).plan
    await expect.poll(saved).toEqual({ off: [iso(6)], weeks: { [iso(0)]: 12 } })

    // The order says what its week looks like before it is saved.
    await page.goto(`${url}/admin/collections/orders/${id}`)
    const line = page.locator('.order-week-line')
    await expect(line).toContainText('10 of 12 hours booked with this')
    await page.locator('#field-hours').fill('15')
    await expect(line).toContainText('That is 3 too many')
    await shot(page, 'order-hours')

    await page.goto(`${url}/admin/collections/orders?show=calendar&month=${iso(5).slice(0, 7)}`)
    await expect(page.locator('.order-calendar')).toContainText('10 of 12 hours booked')
    await expect(page.locator('.order-calendar .off')).toContainText('Day off')
    await shot(page, 'calendar-hours')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${url}/admin/globals/working-hours`)
    await expect(plan).toBeVisible()
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    await expect.poll(wide).toBeLessThanOrEqual(1)
    await shot(page, 'phone-hours')
    await page.request.delete(`${url}/api/orders/${id}`)
    await reset()
  })

  test('things made in the admin are bought in the shop', async ({ page, browser }) => {
    test.setTimeout(240_000)
    await login({ page, user: owner })
    await page.request.post(`${url}/api/globals/card-payments/connect`, {
      data: { key: 'sk_test_good1234567890' },
    })
    const on = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
    const field = (name: string) => page.locator(`#field-${name}`)
    const choose = (name: string, option: string) => pick(field(name), option)
    const save = async () => {
      await page.locator('#action-save').click()
      await page.waitForURL(/products\/\d+/)
    }

    // Lisa makes a seasonal section, and cupcakes in it with a choice that costs more.
    await page.goto(`${url}/admin/collections/shop-sections/create`)
    await field('title').fill('Easter treats')
    await page.locator('#action-save').click()
    await page.waitForURL(/shop-sections\/\d+/)
    await page.goto(`${url}/admin/collections/products/create`)
    const state = page.locator('.product-state')
    await expect(state).toContainText('choose what type')
    await choose('type', 'Shop items')
    await expect(state).toContainText('Add a price')
    await field('name').fill('Dozen cupcakes')
    await choose('sections', 'Easter treats')
    await field('price').fill('45')
    await field('notice').fill('3')
    await expect(state).toContainText('Type its hours of work')
    await field('hours').fill('2')
    await expect(state).not.toContainText('Type its hours of work')
    await choose('weekdays', 'Thursday')
    await choose('weekdays', 'Saturday')
    await expect(state).toContainText('can be ordered')
    await choose('taking', 'Not at the moment: show it in grey')
    await expect(state).toContainText('in the shop in grey')
    await choose('taking', 'While there are hours free')
    await expect(state).toContainText('can be ordered')
    // See "Known problems" in docs/TODO.md.
    await page.waitForTimeout(2000)
    await field('choices').getByRole('button', { name: 'Add Question' }).click()
    await field('choices__0__label').fill('Flavour')
    await field('choices__0__options').getByRole('button', { name: 'Add Option' }).click()
    await field('choices__0__options__0__label').fill('Red velvet')
    await field('choices__0__options__0__price').fill('5')
    await save()
    await shot(page, 'product')

    // Someone orders them.
    const outside = await browser.newContext()
    const visitor = await outside.newPage()
    await visitor.goto(`${url}/shop`)
    await shot(visitor, 'shop')
    await visitor.getByRole('link', { name: 'Order: Dozen cupcakes' }).click()
    const intoBasket = async () => {
      await form.getByRole('button', { name: 'Add to basket' }).click()
    }
    const details = async () => {
      await expect(visitor.getByRole('heading', { name: 'Your basket' })).toBeVisible()
      await visitor.getByLabel('Name', { exact: true }).fill('Niamh Byrne')
      await visitor.getByLabel('Email').fill('niamh@example.com')
      await visitor.getByLabel(/^Phone/).fill('087 1234567')
      await visitor.getByLabel(/I accept/).check()
    }
    const form = visitor.locator('.order-form')
    await form.getByLabel(/^Flavour/).selectOption({ label: 'Red velvet (+€5)' })
    await form.getByLabel('How many').fill('2')
    await intoBasket()
    await expect(form.getByText('Please choose a day.')).toBeVisible()
    await form.getByRole('button', { name: 'Later month' }).click()
    await form.locator('.day-picker-days button:enabled').first().click()
    await expect(form.getByText(/^Chosen: (Thursday|Saturday)/)).toBeVisible()
    await shot(visitor, 'order-form')
    // More than there are hours for in any week.
    await form.getByLabel('How many').fill('30')
    await expect(form.getByText('The most at once is 24')).toBeVisible()
    await form.getByLabel('How many').fill('2')
    await intoBasket()
    await details()
    await expect(visitor.getByRole('link', { name: 'Basket, 1 thing' })).toBeVisible()
    await shot(visitor, 'basket')
    await form.getByRole('button', { name: 'Pay €100' }).click()
    await expect(visitor.getByRole('heading', { name: '€100' })).toBeVisible()
    await visitor.getByLabel('Email').fill('niamh@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    await expect(visitor.getByText('your payment has been received')).toBeVisible()
    await expect(visitor).toHaveURL(/\/pay\/[\w-]{32}/)
    await expect(visitor.getByText('Flavour: Red velvet').first()).toBeVisible()
    await expect(visitor.getByText('Everything is paid')).toBeVisible()
    await shot(visitor, 'bought')

    // A class with an extra, booked online and by hand.
    const post = async (path: string, data: object) =>
      (await (await page.request.post(`${url}/api/${path}`, { data })).json()).doc.id as number
    const lesson = await post('products', {
      name: 'Cupcake class',
      slug: 'cupcake-class',
      sells: 'class',
      price: 45,
      sessions: [{ date: `${on(4)}T12:00:00.000Z`, time: '10am to 1pm', places: 4 }],
      choices: [{ label: 'Goody bag', type: 'tick', price: 10 }],
    })
    await visitor.goto(`${url}/product/cupcake-class`)
    await form.getByRole('radio').check()
    await form.getByLabel(/^Goody bag/).check()
    await form.getByLabel('How many people').fill('2')
    await shot(visitor, 'class-form')
    await intoBasket()
    await details()
    await form.getByRole('button', { name: 'Pay €110' }).click()
    await expect(visitor.getByRole('heading', { name: '€110', exact: true })).toBeVisible()
    await visitor.getByLabel('Email').fill('niamh@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    await expect(visitor.getByText('your payment has been received')).toBeVisible()
    await visitor.goto(`${url}/product/cupcake-class`)
    await expect(form.getByText('2 places left')).toBeVisible()

    await page.goto(`${url}/admin/collections/products/${lesson}`)
    const coming = page.getByRole('region', { name: 'Who is coming' })
    await expect(coming).toContainText('2 of 4 places taken')
    await expect(coming).toContainText('Niamh Byrne')
    await expect(coming).toContainText('Goody bag')
    await shot(page, 'class')
    await coming.getByRole('button', { name: 'Add someone by hand' }).click()
    await coming.getByLabel('Name').fill('Walk In')
    await coming.getByRole('button', { name: 'Add the booking' }).click()
    await page.waitForURL(/orders\/\d+/)
    await expect(page.locator('.order-sums')).toContainText('€45')

    // Both show on the first screen, and the class once in the calendar.
    await page.goto(`${url}/admin`)
    const classes = page.locator('.order-group', {
      has: page.getByRole('heading', { name: 'Classes and events coming up' }),
    })
    await expect(classes).toContainText('3 of 4 places taken')
    await shot(page, 'today-classes')
    await page.goto(`${url}/admin/collections/orders?show=calendar&month=${on(4).slice(0, 7)}`)
    await expect(page.locator('.order-calendar')).toContainText('3 of 4 places taken')
    await expect(page.locator('.order-calendar').getByText('Walk In')).toHaveCount(0)

    // A recipe: nothing to buy until it has its file.
    const pack = (await (
      await page.request.get(
        `${url}/api/products?where[slug][equals]=sugarcoated-summer-bakes-pack`,
      )
    ).json()) as { docs: { id: number }[] }
    await visitor.goto(`${url}/product/sugarcoated-summer-bakes-pack`)
    await expect(form).toHaveCount(0)
    const uploaded = await page.request.post(`${url}/api/private-files`, {
      multipart: {
        file: {
          name: 'summer.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4 bakes'),
        },
      },
    })
    const file = (await uploaded.json()).doc as { id: number; url: string }
    expect((await visitor.request.get(`${url}${file.url}`)).status()).toBe(403)
    await page.request.patch(`${url}/api/products/${pack.docs[0].id}`, {
      data: { files: [file.id] },
    })
    await visitor.reload()
    await intoBasket()
    await details()
    await form.getByRole('button', { name: 'Pay €10' }).click()
    await expect(visitor.getByRole('heading', { name: '€10', exact: true })).toBeVisible()
    await visitor.getByLabel('Email').fill('niamh@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    const got = visitor.waitForEvent('download')
    await visitor.getByRole('link', { name: 'Download summer.pdf' }).click()
    expect((await got).suggestedFilename()).toBe('summer.pdf')
    await shot(visitor, 'download')

    // What the site would have emailed can be read, though it has no account to send from.
    await page.goto(`${url}/admin/collections/sent-emails`)
    await expect(page.getByText('your payment was received').first()).toBeVisible()
    await page.goto(`${url}/admin/globals/customer-emails`)
    await page.getByRole('button', { name: 'Send me an example' }).first().click()
    await expect(page.getByText('has no email account').first()).toBeVisible()
    await shot(page, 'emails')

    // It all fits a phone.
    await visitor.setViewportSize({ width: 390, height: 844 })
    for (const path of ['shop', 'product/cupcake-class', 'product/custom-cake-toppers']) {
      await visitor.goto(`${url}/${path}`)
      const width = await visitor.evaluate(() => document.documentElement.scrollWidth)
      expect(width, path).toBeLessThanOrEqual(390)
      await shot(visitor, `phone-${path.replace(/\W/g, '-')}`)
    }
    await outside.close()
    await page.request.delete(`${url}/api/products/${lesson}`)
    await page.request.delete(`${url}/api/products?where[name][equals]=Dozen cupcakes`)
    await page.request.delete(`${url}/api/shop-sections?where[title][equals]=Easter treats`)
    await page.request.patch(`${url}/api/products/${pack.docs[0].id}`, { data: { files: [] } })
  })

  test('a gift card is bought, and pays for a basket', async ({ page, browser }) => {
    test.setTimeout(180_000)
    await login({ page, user: owner })
    await page.request.post(`${url}/api/globals/card-payments/connect`, {
      data: { key: 'sk_test_good1234567890' },
    })
    const outside = await browser.newContext()
    const visitor = await outside.newPage()
    const form = visitor.locator('.order-form')
    const main = visitor.getByRole('main')
    const details = async () => {
      await visitor.getByLabel('Name', { exact: true }).fill('Orla Quinn')
      await visitor.getByLabel('Email').fill('orla@example.com')
      await visitor.getByLabel(/I accept/).check()
    }
    await visitor.goto(`${url}/product/digital-gift-card`)
    await form.getByLabel('Amount').selectOption('30')
    await form.getByLabel(/^Who is it for/).fill('Mam')
    await form.getByLabel(/^Message/).fill('Happy birthday!')
    await shot(visitor, 'gift-form')
    await form.getByRole('button', { name: 'Add to basket' }).click()
    await details()
    await form.getByRole('button', { name: 'Pay €30' }).click()
    await expect(visitor.getByRole('heading', { name: '€30', exact: true })).toBeVisible()
    await visitor.getByLabel('Email').fill('orla@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    await expect(visitor.getByText('Happy birthday!').first()).toBeVisible()
    const code = await visitor.locator('.pay-gift strong').innerText()
    expect(code).toMatch(/^(\w{4}-){2}\w{4}$/)
    await shot(visitor, 'gift-bought')

    // Lisa sees it, and makes a discount.
    await page.goto(`${url}/admin/collections/gift-cards`)
    await expect(page.getByRole('row', { name: new RegExp(code) })).toContainText('€30')
    await shot(page, 'gift-cards')
    // Left by a run that was stopped halfway.
    await page.request.delete(`${url}/api/discounts?where[code][equals]=Easter10`)
    await page.request.delete(`${url}/api/products?where[slug][equals]=e2e-gift-cake`)
    await page.goto(`${url}/admin/collections/discounts/create`)
    await page.locator('#field-code').fill('Easter10')
    await page.locator('#field-off').fill('10')
    await page.locator('#action-save').click()
    await page.waitForURL(/discounts\/\d+/)

    const made = await page.request.post(`${url}/api/products`, {
      data: {
        name: 'Gift test cake',
        slug: 'e2e-gift-cake',
        sells: 'item',
        when: 'none',
        price: 40,
      },
    })
    const { id } = (await made.json()).doc
    const useIt = async (typed: string) => {
      await visitor.getByLabel(/^Gift card or discount/).fill(typed)
      await visitor.getByRole('button', { name: 'Use it' }).click()
    }
    for (let i = 0; i < 2; i++) {
      await visitor.goto(`${url}/product/e2e-gift-cake`)
      await form.getByRole('button', { name: 'Add to basket' }).click()
      await expect(visitor.locator('.basket-lines li')).toHaveCount(i + 1)
    }
    await visitor.getByRole('button', { name: 'Remove Gift test cake' }).first().click()
    await expect(visitor.locator('.basket-lines li')).toHaveCount(1)
    await expect(visitor.getByRole('link', { name: 'Basket, 1 thing' })).toBeVisible()
    await useIt('nonsense')
    await expect(visitor.getByText('is not a code we know')).toBeVisible()
    await useIt('easter 10')
    await expect(main).toContainText('Discount Easter10')
    await useIt(code.toLowerCase())
    await expect(main).toContainText(`Gift card ${code}`)
    await details()
    await visitor.getByLabel(/^Phone/).fill('087 1234567')
    await shot(visitor, 'basket-codes')
    await visitor.setViewportSize({ width: 390, height: 844 })
    const width = await visitor.evaluate(() => document.documentElement.scrollWidth)
    expect(width).toBeLessThanOrEqual(390)
    await shot(visitor, 'phone-basket')
    await visitor.setViewportSize({ width: 1280, height: 800 })
    await form.getByRole('button', { name: 'Pay €6' }).click()
    await expect(visitor.getByRole('heading', { name: '€6', exact: true })).toBeVisible()
    await visitor.getByLabel('Email').fill('orla@example.com')
    await visitor.getByRole('button', { name: 'Pay' }).click()
    await expect(visitor.getByText('Everything is paid')).toBeVisible()
    await visitor.goto(`${url}/basket`)
    await expect(visitor.getByText('nothing in it yet')).toBeVisible()
    await outside.close()
    await page.request.delete(`${url}/api/products/${id}`)
    await page.request.delete(`${url}/api/discounts?where[code][equals]=Easter10`)
  })

  test('photos sent with an enquiry are seen by Lisa alone', async ({ page, browser }) => {
    test.setTimeout(120_000)
    await login({ page, user: owner })
    const { docs } = await (
      await page.request.get(`${url}/api/forms?where[title][equals]=Celebration cake enquiry`)
    ).json()
    // Only what this is about, so that nothing else has to be filled in.
    const before = docs[0].fields
    const fields = [
      { label: 'Name', type: 'text', required: true },
      { label: 'Photos for reference', type: 'photos', required: true },
    ]
    await page.request.patch(`${url}/api/forms/${docs[0].id}`, { data: { fields } })

    const outside = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const visitor = await outside.newPage()
    await visitor.goto(`${url}/celebration-cakes`, { waitUntil: 'networkidle' })
    const form = visitor.locator('form.block-form')
    const box = form.getByLabel(/^Photos for reference/)
    const pictures = ['2020-08-fruitcake.jpg', '2020-08-testimonials-2.jpg'].map(
      (name) => `src/seed/images/${name}`,
    )
    await box.setInputFiles(pictures[0])
    await box.setInputFiles(pictures[1])
    await expect(form.locator('.photos img')).toHaveCount(2)
    await form.getByRole('button', { name: 'Remove 2020-08-fruitcake.jpg' }).click()
    await expect(form.locator('.photos img')).toHaveCount(1)
    await box.setInputFiles(pictures[0])
    await form.getByLabel(/^Name/).fill('Fiadh Photo')
    await form.scrollIntoViewIfNeeded()
    await shot(visitor, 'phone-photos')
    await form.locator('button[type=submit]').click()
    await expect(form.locator('[role=status]')).toContainText('Thank you')
    await expect(form.locator('.photos img')).toHaveCount(0)

    await page.goto(`${url}/admin/collections/form-entries`)
    await page.getByRole('link', { name: 'Fiadh Photo' }).click()
    const photo = page.locator('.enquiry-photos img')
    await expect(photo).toHaveCount(2)
    await expect
      .poll(() => photo.first().evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(100)
    await shot(page, 'enquiry-photos')
    const address = new URL((await photo.first().getAttribute('src'))!, url).href
    expect((await page.request.get(address)).status()).toBe(200)
    expect((await visitor.request.get(address)).status()).toBe(403)
    await outside.close()
    await page.getByRole('button', { name: 'Make an order' }).click()
    await page.waitForURL(/collections\/orders\/\d+/)
    await expect(page.locator('#field-pictures')).toContainText('customer-')
    await page.locator('#field-pictures').scrollIntoViewIfNeeded()
    await shot(page, 'order-photos')
    await page.request.patch(`${url}/api/forms/${docs[0].id}`, { data: { fields: before } })
  })

  test('a new type of product gets its place, and who pays picks delivery', async ({
    page,
    browser,
  }) => {
    test.setTimeout(150_000)
    await login({ page, user: owner })
    const name = 'E2E hampers'
    const remove = async () => {
      const { docs } = await (
        await page.request.get(`${url}/api/product-types?where[name][equals]=${name}`)
      ).json()
      for (const { id } of docs) {
        await page.request.delete(`${url}/api/products?where[type][equals]=${id}`)
        await page.request.delete(`${url}/api/orders?where[type][equals]=${id}`)
        await page.request.delete(`${url}/api/product-types/${id}`)
      }
    }
    await remove()
    // Lisa makes the type, all in the admin.
    await page.goto(`${url}/admin/collections/product-types/create`)
    await pick(page.locator('#field-gets'), 'They collect it, or you deliver it')
    await pick(page.locator('#field-ways'), 'They collect it')
    await pick(page.locator('#field-ways'), 'You deliver it')
    await page.locator('#field-name').fill(name)
    await page.locator('#field-delivery').fill('7')
    await page.locator('#field-deposit').fill('10')
    await page.locator('#action-save').click()
    await page.waitForURL(/product-types\/\d+/)

    // It is in the menu, and a new order of it starts as usual for it.
    await page.setViewportSize({ width: 1500, height: 1000 })
    await page.goto(`${url}/admin/collections/orders`)
    await page.locator('.menu-types').getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { name: `Orders: ${name}` })).toBeVisible()
    await expect(page.getByText('No orders here')).toBeVisible()
    await shot(page, 'type-orders')
    await page.getByRole('link', { name: 'New order' }).click()
    await expect(page.locator('#field-type')).toContainText(name)
    await expect(page.locator('#field-deliveryPrice')).toHaveValue('7')
    await page.locator('#field-title').fill('Picnic hamper')
    await page.locator('#field-price').fill('40')
    await page.locator('#action-save').click()
    await page.waitForURL(/orders\/\d+/)
    const money = page.getByRole('region', { name: 'Payments' })
    await expect(money).toContainText('€10 to pay')
    const link = await page.getByLabel('Payment link for this customer').inputValue()

    const outside = await browser.newContext()
    const visitor = await outside.newPage()
    await visitor.goto(link)
    await expect(visitor.getByRole('button', { name: /^Pay/ })).toHaveCount(0)
    await visitor.getByLabel('Deliver it, for €7').check()
    await visitor.getByLabel('Address to deliver to').fill('1 Main Street, Cahir')
    await visitor.getByRole('button', { name: 'Continue' }).click()
    await expect(visitor.getByText('€47').first()).toBeVisible()
    await expect(visitor.getByText('How would you like to get it?')).toHaveCount(0)
    await shot(visitor, 'type-chosen')
    await outside.close()
    await page.reload()
    await expect(page.locator('#field-address')).toHaveValue('1 Main Street, Cahir')

    // A product of it starts the same way.
    await page.goto(`${url}/admin/collections/products/create`)
    await pick(page.locator('#field-type'), name)
    await expect(page.locator('#field-delivery')).toHaveValue('7')
    await expect(page.locator('#field-deposit')).toHaveValue('10')
    await expect(page.locator('#field-stock')).toBeHidden()
    await remove()
  })

  test('events list themselves, and a free one is booked', async ({ page, browser }) => {
    test.setTimeout(150_000)
    await login({ page, user: owner })
    const names = ['E2E free evening', 'E2E market']
    for (const name of names) {
      await page.request.delete(`${url}/api/products?where[name][equals]=${name}`)
    }
    // Lisa makes one, with a price of nothing.
    await page.goto(`${url}/admin/collections/products/create`)
    await pick(page.locator('#field-type'), 'Classes and events')
    await expect(page.locator('#field-booking')).toContainText('book and pay on the website')
    await page.locator('#field-name').fill(names[0])
    await page.locator('#field-price').fill('0')
    await page.locator('#action-save').click()
    await page.waitForURL(/products\/\d+/)
    const id = page.url().match(/\d+$/)![0]
    const on = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) + 'T12:00:00.000Z'
    await page.request.patch(`${url}/api/products/${id}`, {
      data: { slug: 'e2e-free', sessions: [{ date: on(3), time: '7pm', places: 4 }] },
    })
    await page.request.post(`${url}/api/products`, {
      data: {
        ...{ name: names[1], slug: 'e2e-market', sells: 'class', booking: 'none' },
        ...{ place: 'Cahir', sessions: [{ date: on(2) }] },
      },
    })

    const outside = await browser.newContext()
    const visitor = await outside.newPage()
    await visitor.goto(`${url}/all-events`)
    const line = (name: string) => visitor.locator('.block-events li').filter({ hasText: name })
    await expect(line(names[0])).toContainText('Free')
    await expect(line(names[0])).toContainText('4 places left')
    await expect(line(names[1])).toContainText('Cahir')
    await shot(visitor, 'events')
    await line(names[1])
      .getByRole('link', { name: /^Details/ })
      .click()
    await expect(visitor.getByText('No need to book')).toBeVisible()
    await visitor.goto(`${url}/all-events`)
    await line(names[0]).getByRole('link', { name: /^Book/ }).click()
    const form = visitor.locator('.order-form')
    await form.getByRole('radio').check()
    await form.getByRole('button', { name: 'Add to basket' }).click()
    await visitor.getByLabel('Name', { exact: true }).fill('Una Free')
    await visitor.getByLabel('Email').fill('una@example.com')
    await visitor.getByLabel(/^Phone/).fill('087 1234567')
    await visitor.getByLabel(/I accept/).check()
    await form.getByRole('button', { name: 'Place the order' }).click()
    await expect(visitor.getByRole('heading', { name: 'Hello Una' })).toBeVisible()
    await shot(visitor, 'event-booked')
    await visitor.setViewportSize({ width: 390, height: 844 })
    await visitor.goto(`${url}/all-events`)
    await expect(line(names[0])).toContainText('3 places left')
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThan(391)
    await shot(visitor, 'phone-events')

    // The list shows in the page editor too.
    const { docs } = await (
      await page.request.get(`${url}/api/pages?where[slug][equals]=all-events&depth=0`)
    ).json()
    await page.setViewportSize({ width: 1500, height: 1000 })
    await page.goto(`${url}/visual-editor/${docs[0].id}`)
    await expect(
      page.frameLocator('iframe').first().locator('.block-events li').first(),
    ).toBeVisible()
    await shot(page, 'editor-events')
    await outside.close()
    for (const name of names) {
      await page.request.delete(`${url}/api/products?where[name][equals]=${name}`)
    }
  })

  test('the account to send from is added in the admin', async ({ page }) => {
    await login({ page, user: owner })
    await page.goto(`${url}/admin/globals/form-settings`)
    const box = page.getByRole('region', { name: 'The account the site sends from' })
    await expect(box).toContainText('cannot send any emails until')
    // With Gmail there is nothing more to fill in.
    await box.getByLabel('Address to send from').fill('lisa@gmail.com')
    await expect(box.getByLabel('Outgoing mail server')).toHaveCount(0)
    await box.getByLabel('Address to send from').fill('lisa@example.ie')
    await box.getByLabel('Password of that account').fill('secret')
    await expect(box.getByRole('button', { name: 'Connect' })).toBeDisabled()
    await box.getByLabel('Outgoing mail server').fill('127.0.0.1:1')
    await box.getByRole('button', { name: 'Connect' }).click()
    await expect(box.getByRole('status')).toContainText('could not be reached')
    await expect(box.getByRole('status')).toBeVisible()
    await shot(page, 'mailbox')
  })

  test('strangers see no orders, and the old deposits are gone', async ({ request, page }) => {
    for (const path of [
      'orders',
      'customers',
      'payments',
      'form-entries',
      'private-files',
      'sent-emails',
      'checkouts',
      'basket-items',
      'gift-cards',
      'discounts',
      'globals/card-payments',
      'globals/form-settings',
    ]) {
      expect((await request.get(`${url}/api/${path}`)).status(), path).toBe(403)
    }
    expect((await request.get(`${url}/api/orders/1/money`)).status()).toBe(401)
    for (const path of ['connect', 'disconnect']) {
      expect((await request.post(`${url}/api/globals/form-settings/${path}`)).status()).toBe(401)
    }
    await page.goto(`${url}/product/wedding-cake-deposit-link`)
    await expect(page).toHaveURL(/\/weddings$/)
    await expect(page.getByRole('link', { name: /pay deposit/i })).toHaveCount(0)
  })
})
