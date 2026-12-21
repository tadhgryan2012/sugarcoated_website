import { test, expect } from '@playwright/test'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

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

  test('unknown nested path is a 404 with header and footer', async ({ page }) => {
    for (const path of ['/cakeschool/foo/', '/cakeschool/welcome-to-sugarcoated-cake-school/']) {
      const response = await page.goto(url + path)

      expect(response!.status(), path).toBe(404)
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()
    }
  })

  test('other routes still resolve', async ({ request }) => {
    for (const path of ['/admin', '/api/users/me', '/api/globals/header', '/my-route', '/shop']) {
      expect((await request.get(url + path)).status(), path).toBe(200)
    }
  })

  test('newsletter says not available', async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' })
    const footer = page.getByRole('contentinfo')

    await footer
      .getByRole('textbox', { name: 'Subscribe to my newsletter' })
      .fill('someone@example.com')
    await footer.getByRole('button', { name: 'Subscribe' }).click()
    await expect(footer.getByText('signup is not available yet')).toBeVisible()
    await expect(footer.getByText(`Copyright © ${new Date().getFullYear()}`)).toBeVisible()
  })
})

test.describe('Home page', () => {
  // Its own user: the admin tests delete and recreate theirs while these run.
  const editor = { email: 'editor@example.com', password: 'test' }

  test.beforeAll(async () => {
    await seedTestUser(editor)
  })

  test.afterAll(async () => {
    await cleanupTestUser(editor)
  })

  test('home shows intro, 3 cards, testimonials', async ({ page }) => {
    await page.goto(url)
    const main = page.getByRole('main')

    await expect(main.getByRole('heading', { level: 1 })).toHaveText(/Made For You\s*With Love/)
    await expect(main.getByRole('img', { name: 'Cakes by Sugarcoated By Lisa' })).toBeAttached()
    await expect(main.getByRole('article')).toHaveCount(3)
    await expect(main.getByRole('article').first().getByRole('link')).toHaveAttribute(
      'href',
      '/weddings/',
    )
    await expect(main.getByRole('heading', { name: 'Testimonials' })).toBeVisible()
    await expect(main.getByRole('button', { name: /Show testimonial/ })).toHaveCount(6)
  })

  test('slider goes on after a mouse click but waits for keyboard focus', async ({ page }) => {
    await page.clock.install()
    await page.goto(url, { waitUntil: 'networkidle' })
    const dot = (n: number) => page.getByRole('button', { name: `Show testimonial ${n}` })

    await dot(2).click()
    await page.mouse.move(0, 0)
    await page.clock.runFor(9500)
    await expect(dot(3)).toHaveAttribute('aria-current', 'true')

    await page.keyboard.press('Tab')
    await expect(dot(3)).toBeFocused()
    await page.clock.runFor(20000)
    await expect(dot(3)).toHaveAttribute('aria-current', 'true')
  })

  test('admin edit appears on home', async ({ page, request }) => {
    const login = await request.post(`${url}/api/users/login`, { data: editor })
    const headers = { Authorization: `JWT ${(await login.json()).token}` }
    const read = await request.get(`${url}/api/globals/home-page`)
    const { testimonials } = await read.json()
    const save = async (name: string) => {
      const response = await request.post(`${url}/api/globals/home-page`, {
        headers,
        data: { testimonials: [{ ...testimonials[0], name }, ...testimonials.slice(1)] },
      })
      expect(response.ok()).toBe(true)
    }

    await save('Edited In Admin')
    try {
      await page.goto(url)
      await expect(page.getByRole('main').getByText('Edited In Admin')).toBeVisible()
    } finally {
      await save(testimonials[0].name)
    }
  })

  test('line breaks typed in the intro text are kept', async ({ page, request }) => {
    const login = await request.post(`${url}/api/users/login`, { data: editor })
    const headers = { Authorization: `JWT ${(await login.json()).token}` }
    const read = await request.get(`${url}/api/globals/home-page`)
    const { intro } = await read.json()
    const save = async (body: string) => {
      const response = await request.post(`${url}/api/globals/home-page`, {
        headers,
        data: { intro: { body } },
      })
      expect(response.ok()).toBe(true)
    }

    await save('Typed line one\nTyped line two')
    try {
      await page.goto(url)
      const text = page.getByRole('main').getByText('Typed line one')
      expect(await text.innerText()).toBe('Typed line one\nTyped line two')
    } finally {
      await save(intro.body)
    }
  })

  test('a right-hand submenu stays on screen on a tablet', async ({ page }) => {
    for (const width of [768, 900, 1099]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(url, { waitUntil: 'networkidle' })

      for (const name of ['SHOP submenu', 'CAKES']) {
        const toggle = page.getByRole('button', { name })
        await toggle.focus()
        await page.keyboard.press('Enter')
        const submenu = page.locator('li[data-item]', { has: toggle }).locator('.submenu')
        const box = (await submenu.boundingBox())!
        expect(box.x, `${name} at ${width}px`).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, `${name} at ${width}px`).toBeLessThanOrEqual(width)
        await page.keyboard.press('Escape')
      }
    }
  })
})
