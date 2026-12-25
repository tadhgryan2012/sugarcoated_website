import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { seedTestUser, cleanupTestUser, testUser } from '../helpers/seedUser'

test.describe('Admin Panel', () => {
  let page: Page
  const shot = (name: string) =>
    process.env.SHOTS &&
    page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

  test.beforeAll(async ({ browser }, testInfo) => {
    await seedTestUser()

    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    // Or a test that fails after these shows this page instead of its own.
    await page.context().close()
    await cleanupTestUser()
  })

  test('can navigate to dashboard', async () => {
    await page.goto('http://localhost:3000/admin')
    await expect(page).toHaveURL('http://localhost:3000/admin')
    const dashboardArtifact = page.locator('span[title="Dashboard"]').first()
    await expect(dashboardArtifact).toBeVisible()
  })

  test('the menu is short, and the first screen says what each part is for', async () => {
    test.setTimeout(120_000)
    page.setDefaultTimeout(15_000)
    await page.setViewportSize({ width: 1500, height: 1000 })
    await page.goto('http://localhost:3000/admin')
    await expect(page.locator('.menu-cards li')).toHaveCount(14)
    await expect(page.locator('.nav-group a.nav__link')).toHaveCount(14)
    await shot('menu-home')
    for (const [first, others] of [
      [
        'Products',
        ['Types of product', 'Sections of the shop', 'Private files', 'Days off and wording'],
      ],
      ['Gift cards', ['Discount codes']],
      ['Menu and footer', ['Footer at the bottom']],
      ['Emails', ['Already sent', 'Your email account']],
    ] as const) {
      await page.goto('http://localhost:3000/admin')
      await page
        .locator('.menu-cards')
        .getByRole('link', { name: new RegExp(`^${first}`) })
        .click()
      const tabs = page.getByRole('navigation', { name: 'Related screens' })
      await expect(tabs.locator('[aria-current]')).toBeVisible()
      await shot(`menu-${first}`)
      for (const other of others) {
        await tabs.getByRole('link', { name: other }).click()
        await expect(tabs.locator('[aria-current]')).toHaveText(other)
        await shot(`menu-${other}`)
      }
    }
    await page.goto('http://localhost:3000/admin/collections/products')
    await expect(page.locator('.collection-list tbody')).toContainText('€145')
    await expect(page.getByText('general:null')).toHaveCount(0)
    await expect(page.locator('.doc-tabs')).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    for (const path of ['', '/collections/products', '/globals/customer-emails']) {
      await page.goto(`http://localhost:3000/admin${path}`)
      await expect(page.locator('.menu-tabs, .menu-cards').first()).toBeVisible()
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, path).toBeLessThanOrEqual(390)
      await shot(`menu-phone${path.replaceAll('/', '-')}`)
    }
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('can navigate to list view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users')
    // Payload sometimes adds a query string, e.g. ?limit=10
    await expect(page).toHaveURL(/^http:\/\/localhost:3000\/admin\/collections\/users(\?.*)?$/)
    const listViewArtifact = page.locator('h1', { hasText: 'Logins' }).first()
    await expect(listViewArtifact).toBeVisible()
  })

  test('can navigate to edit view', async () => {
    await page.goto('http://localhost:3000/admin/collections/users/create')
    await expect(page).toHaveURL(/\/admin\/collections\/users\/[a-zA-Z0-9-_]+/)
    const editViewArtifact = page.locator('input[name="email"]')
    await expect(editViewArtifact).toBeVisible()
  })
})
