import { test, expect } from '@playwright/test'

const url = 'http://localhost:3000'
const phoneViewport = { width: 390, height: 844 }

test.describe('Header and footer', () => {
  test('header shows phone and menu', async ({ page }) => {
    await page.goto(url)

    await expect(page).toHaveTitle('Bespoke handcrafted cakes for your special occasions')
    const header = page.getByRole('banner')
    await expect(header.getByRole('link', { name: '087 2765185' })).toHaveAttribute(
      'href',
      'tel:0872765185',
    )
    await expect(header.getByRole('button', { name: 'SERVICES' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'HOME' })).toHaveAttribute('aria-current', 'page')
  })

  test('dropdown opens by keyboard', async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' })
    const services = page.getByRole('button', { name: 'SERVICES' })
    const item = page.getByRole('link', { name: 'School Workshops' })

    await expect(item).toBeHidden()
    await services.focus()
    await page.keyboard.press('Enter')
    await expect(services).toHaveAttribute('aria-expanded', 'true')
    await expect(item).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(item).toBeHidden()
    await expect(services).toBeFocused()
  })

  test('dropdown opens by mouse and stays open when clicked', async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' })
    const services = page.getByRole('button', { name: 'SERVICES' })
    const item = page.getByRole('link', { name: 'School Workshops' })

    await services.hover()
    await expect(item).toBeVisible()
    await services.click()
    await expect(item).toBeVisible()
    await item.hover()
    await expect(item).toBeVisible()
    await page.mouse.move(640, 600)
    await expect(item).toBeHidden()
  })

  test('dropdown opens and closes by touch', async ({ browser }) => {
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 1024, height: 768 },
    })
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'networkidle' })
    const services = page.getByRole('button', { name: 'SERVICES' })
    const item = page.getByRole('link', { name: 'School Workshops' })

    await services.tap()
    await expect(item).toBeVisible()
    await services.tap()
    await expect(item).toBeHidden()
    await services.tap()
    await page.touchscreen.tap(500, 600)
    await expect(item).toBeHidden()
    await context.close()
  })

  test('phone menu', async ({ page }) => {
    await page.setViewportSize(phoneViewport)
    await page.goto(url, { waitUntil: 'networkidle' })
    const header = page.getByRole('banner')
    const about = header.getByRole('link', { name: 'ABOUT ME' })

    await expect(about).toBeHidden()
    await header.getByRole('button', { name: 'Menu', exact: true }).click()
    await expect(about).toBeVisible()
    await expect(header.getByRole('link', { name: 'School Workshops' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'SHOP', exact: true })).toBeVisible()
  })

  test('newsletter says not available', async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' })
    const footer = page.getByRole('contentinfo')

    await footer.getByRole('textbox', { name: 'Email' }).fill('someone@example.com')
    await footer.getByRole('button', { name: 'Subscribe' }).click()
    await expect(footer.getByText('signup is not available yet')).toBeVisible()
    await expect(footer.getByText(`Copyright © ${new Date().getFullYear()}`)).toBeVisible()
  })
})
