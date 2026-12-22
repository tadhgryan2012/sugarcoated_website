import { expect, test, type APIRequestContext } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
const editor = { email: 'preview@example.com', password: 'test' }

test.describe('Live preview', () => {
  let headers: Record<string, string>
  let id: number

  const clear = (request: APIRequestContext) =>
    request.delete(`${url}/api/pages?where[title][like]=Preview`, { headers })

  test.beforeAll(async ({ request }) => {
    await seedTestUser(editor)
    const signedIn = await request.post(`${url}/api/users/login`, { data: editor })
    headers = { Authorization: `JWT ${(await signedIn.json()).token}` }
    await clear(request)
    const response = await request.post(`${url}/api/pages`, {
      headers,
      data: {
        title: 'Preview page',
        slug: 'preview-test',
        _status: 'published',
        rows: [{ columns: [{ blocks: [{ blockType: 'heading', text: 'Old words' }] }] }],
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
    for (const path of [`/preview/pages/${id}`, '/preview/home', '/preview/users/1']) {
      expect((await page.goto(url + path))!.status(), path).toBe(404)
    }
  })

  test('the page beside the editor changes while typing, and visitors see it only once published', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/collections/pages/${id}`)
    await page.locator('#live-preview-toggler, .live-preview-toggler').first().click()

    const preview = page.frameLocator('iframe')
    await expect(preview.getByRole('heading', { name: 'Old words' })).toBeVisible()

    await page.locator('#field-rows__0__columns__0__blocks__0__text').fill('New words')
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
    await page.goto(`${url}/admin/collections/pages/create`)
    await page.locator('#field-title').fill('Preview brand new')
    await page.locator('#field-slug').fill('preview-new')
    // The draft gets its own address in the admin as soon as it has saved itself.
    await expect(page).toHaveURL(/collections\/pages\/\d+/, { timeout: 20_000 })
    // The editor redraws once after the first save, which can close a preview just opened.
    await expect(async () => {
      if (!(await page.locator('iframe').count())) {
        await page.locator('#live-preview-toggler, .live-preview-toggler').first().click()
      }
      await expect(page.frameLocator('iframe').getByRole('banner')).toBeVisible({ timeout: 5000 })
    }).toPass()
    expect(
      (await (await page.context().browser()!.newPage()).goto(`${url}/preview-new`))!.status(),
    ).toBe(404)
  })

  test('the home page can be previewed beside its form', async ({ page }) => {
    test.setTimeout(120_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/globals/home-page`)
    await page.locator('#live-preview-toggler, .live-preview-toggler').first().click()
    await expect(page.frameLocator('iframe').getByRole('contentinfo')).toBeVisible({
      timeout: 20_000,
    })
  })
})
