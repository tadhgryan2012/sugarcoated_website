import { expect, test, type APIRequestContext } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
const editor = { email: 'visual@example.com', password: 'test' }

test.describe('Visual editor', () => {
  let headers: Record<string, string>
  let id: number

  const clear = (request: APIRequestContext) =>
    request.delete(`${url}/api/pages?where[title][like]=Visual`, { headers })

  test.beforeAll(async ({ request }) => {
    await seedTestUser(editor)
    const signedIn = await request.post(`${url}/api/users/login`, { data: editor })
    headers = { Authorization: `JWT ${(await signedIn.json()).token}` }
    await clear(request)
    const response = await request.post(`${url}/api/pages`, {
      headers,
      data: {
        title: 'Visual page',
        slug: 'visual-test',
        _status: 'published',
        rows: [
          {
            background: 'blush',
            columns: [{ blocks: [{ blockType: 'heading', text: 'Old words' }] }],
          },
        ],
      },
    })
    expect(response.ok(), await response.text()).toBe(true)
    id = (await response.json()).doc.id
  })

  test.afterAll(async ({ request }) => {
    await clear(request)
    await cleanupTestUser(editor)
  })

  test('a visitor cannot open it', async ({ page }) => {
    expect((await page.goto(`${url}/visual-editor/${id}`))!.status()).toBe(404)
  })

  test('words are changed by clicking them, saved as a draft, then published', async ({
    page,
    browser,
  }) => {
    test.setTimeout(150_000)
    await login({ page, user: editor })
    await page.goto(`${url}/admin/collections/pages/${id}`)
    await page.getByRole('link', { name: 'Edit visually' }).click()

    const canvas = page.frameLocator('iframe#preview-frame')
    const heading = canvas.getByRole('heading', { name: 'Old words' })
    await expect(heading).toBeVisible({ timeout: 60_000 })
    // It looks as it does on the site, in the site's text colour.
    await expect(heading).toHaveCSS('color', 'rgb(83, 53, 55)')
    await heading.click()
    await page.getByRole('textbox', { name: 'Heading words' }).fill('New words')
    await expect(canvas.getByRole('heading', { name: 'New words' })).toBeVisible()

    const visitor = await (await browser.newContext()).newPage()
    const shows = async (words: string) => {
      await visitor.goto(`${url}/visual-test`)
      await expect(visitor.getByRole('heading', { name: words })).toBeVisible()
    }

    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Draft saved')
    await shows('Old words')

    await page.getByText('Publish', { exact: true }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Published')
    await shows('New words')
    // The rest of the row is as it was.
    await expect(visitor.locator('section.row-blush')).toHaveCount(1)
  })
})
