import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'
import { heading } from '../helpers/heading'

const url = 'http://localhost:3000'
const editor = { email: 'preview@example.com', password: 'test' }

/** The admin remembers that the preview was open, so only press the button if it is closed. */
async function openPreview(page: Page) {
  const button = page.locator('#live-preview-toggler')
  // The editor redraws once after a first save, which can close a preview just opened.
  await expect(async () => {
    if ((await button.getAttribute('aria-label')) !== 'Exit Live Preview') await button.click()
    await expect(page.locator('iframe')).toBeVisible({ timeout: 3000 })
  }).toPass()
}

test.describe('Live preview', () => {
  let headers: Record<string, string>
  let id: number

  const clear = (request: APIRequestContext) =>
    request.delete(`${url}/api/posts?where[title][like]=Preview`, { headers })

  test.beforeAll(async ({ request }) => {
    await seedTestUser(editor)
    const signedIn = await request.post(`${url}/api/users/login`, { data: editor })
    headers = { Authorization: `JWT ${(await signedIn.json()).token}` }
    await clear(request)
    const response = await request.post(`${url}/api/posts`, {
      headers,
      data: {
        title: 'Preview page',
        date: '2026-01-01',
        slug: 'preview-test',
        _status: 'published',
        rows: [{ columns: [{ blocks: [heading('Old words')] }] }],
      },
    })
    expect(response.ok(), await response.text()).toBe(true)
    id = (await response.json()).doc.id
  })

  test.afterAll(async ({ request }) => {
    await clear(request)
    await cleanupTestUser(editor)
  })

  test('a visitor cannot open a preview', async ({ page }) => {
    for (const path of [`/preview/posts/${id}`, '/preview/home', '/preview/users/1']) {
      expect((await page.goto(url + path))!.status(), path).toBe(404)
    }
  })

  test('the page beside the editor changes while typing, and visitors see it only once published', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/collections/posts/${id}`)
    await openPreview(page)

    const preview = page.frameLocator('iframe')
    await expect(preview.getByRole('heading', { name: 'Old words' })).toBeVisible()

    // The form draws fields as they are scrolled to.
    for (const id of ['rows-row-0', 'rows-0-columns-row-0', 'rows-0-columns-0-blocks-row-0']) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: 'start' }))
    }
    const words = page.locator('#rows-0-columns-0-blocks-row-0 [contenteditable=true]').first()
    await words.fill('New words')
    await expect(preview.getByRole('heading', { name: 'New words' })).toBeVisible({
      timeout: 20_000,
    })

    const visitor = await (await browser.newContext()).newPage()
    await visitor.goto(`${url}/preview-test`)
    await expect(visitor.getByRole('heading', { name: 'Old words' })).toBeVisible()

    await page.getByRole('button', { name: 'Publish changes' }).click()
    await expect(async () => {
      await visitor.reload()
      await expect(visitor.getByRole('heading', { name: 'New words' })).toBeVisible({
        timeout: 1000,
      })
    }).toPass()
  })

  test('a new page saves itself and can be previewed', async ({ page }) => {
    test.setTimeout(120_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/collections/posts/create`)
    await page.locator('#field-title').fill('Preview brand new')
    await page.locator('#field-slug').fill('preview-new')
    // The draft gets its own address in the admin as soon as it has saved itself.
    await expect(page).toHaveURL(/collections\/posts\/\d+/, { timeout: 20_000 })
    await openPreview(page)
    await expect(page.frameLocator('iframe').getByRole('banner')).toBeVisible({ timeout: 20_000 })
    expect(
      (await (await page.context().browser()!.newPage()).goto(`${url}/preview-new`))!.status(),
    ).toBe(404)
  })

  test('the home page can be previewed beside its form', async ({ page }) => {
    test.setTimeout(120_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/globals/home-page`)
    await openPreview(page)
    await expect(page.frameLocator('iframe').getByRole('contentinfo')).toBeVisible({
      timeout: 20_000,
    })
  })

  test('a long page: whole preview in view, its own scrolling, and clicks find their place', async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000)
    const rows = Array.from({ length: 8 }, (_, i) => ({
      columns: [{ blocks: [heading(`Part ${i + 1}`)] }],
    }))
    const response = await request.post(`${url}/api/posts`, {
      headers,
      data: {
        title: 'Preview long',
        date: '2026-01-01',
        slug: 'preview-long',
        _status: 'published',
        rows,
      },
    })
    const long = (await response.json()).doc.id

    await page.setViewportSize({ width: 1440, height: 800 })
    await login({ page, user: editor })
    await page.goto(`${url}/admin/collections/posts/${long}`)
    await openPreview(page)
    const preview = page.frameLocator('iframe')
    await expect(preview.getByRole('heading', { name: 'Part 1' })).toBeVisible({ timeout: 20_000 })

    // Nothing hangs below the window, even before scrolling past the title.
    const bottom = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!
      return box.y + box.height
    }
    await expect.poll(() => bottom('iframe')).toBeLessThanOrEqual(801)
    await expect.poll(() => bottom('.collection-edit__main')).toBeLessThanOrEqual(801)

    // A computer-sized page is shrunk until all of its width is in view.
    await page.getByText('Responsive', { exact: true }).first().click()
    await page.getByText('Computer', { exact: true }).click()
    const area = page.locator('.live-preview-window__main')
    await expect(async () => {
      const outer = (await area.boundingBox())!
      const frame = (await page.locator('iframe').boundingBox())!
      expect(frame.x).toBeGreaterThanOrEqual(outer.x)
      expect(frame.x + frame.width).toBeLessThanOrEqual(outer.x + outer.width + 1)
      expect(frame.y + frame.height).toBeLessThanOrEqual(outer.y + outer.height + 1)
    }).toPass()

    // Shrunk, but still laid out as a computer screen, and then as a phone.
    const inside = () =>
      preview.locator('html').evaluate((html) => html.ownerDocument.defaultView!.innerWidth)
    await expect.poll(inside).toBe(1280)
    await page.getByText('Computer', { exact: true }).first().click()
    await page.getByText('Phone', { exact: true }).click()
    await expect.poll(inside).toBe(390)
    await expect(async () => {
      const outer = (await area.boundingBox())!
      const frame = (await page.locator('iframe').boundingBox())!
      expect(frame.height).toBeGreaterThan(300)
      expect(frame.y + frame.height).toBeLessThanOrEqual(outer.y + outer.height + 1)
    }).toPass()

    // Clicking words in the preview opens them in the form.
    await preview.getByRole('heading', { name: 'Part 7' }).click()
    const field = page.locator('#rows-6-columns-0-blocks-row-0')
    await expect(field).toBeInViewport()

    // Clicking in the form brings the preview to the same place.
    const second = page.locator('#rows-1-columns-0-blocks-row-0 [contenteditable=true]').first()
    // The form draws fields as they are scrolled to, so scroll there as a person would.
    for (const id of ['rows-row-1', 'rows-1-columns-row-0', 'rows-1-columns-0-blocks-row-0']) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: 'start' }))
    }
    await second.click()
    await expect(preview.getByRole('heading', { name: 'Part 2' })).toBeInViewport()
    await expect(preview.locator('.editing-now')).toHaveText('Part 2')

    // The form scrolls by itself, leaving the preview where it is.
    const form = page.locator('.collection-edit__main')
    expect(await form.evaluate((el) => el.scrollHeight > el.clientHeight + 100)).toBe(true)
  })
})
