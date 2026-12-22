import { expect, test, type APIRequestContext } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
// The smallest possible picture.
const dot = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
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
    // The list of pages opens the page itself.
    await page.goto(`${url}/admin/collections/pages`)
    await page.getByRole('link', { name: 'Visual page' }).click()

    const canvas = page.frameLocator('iframe#preview-frame')
    const heading = canvas.getByRole('heading', { name: 'Old words' })
    await expect(heading).toBeVisible({ timeout: 60_000 })
    // The whole page is there, looking as it does on the site.
    await expect(canvas.getByRole('banner')).toBeVisible()
    await expect(canvas.getByRole('contentinfo')).toBeVisible()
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

  test('a row is added at the foot of another, typed into, and saved', async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000)
    await login({ page, user: editor })
    await page.goto(`${url}/visual-editor/${id}`)
    const canvas = page.frameLocator('iframe#preview-frame')
    const end = canvas.locator('.row-end').first()
    await expect(end).toBeVisible({ timeout: 60_000 })
    await end.hover()
    await end.getByRole('button', { name: 'Text' }).click()
    await canvas.locator('.ProseMirror').last().click()
    await page.keyboard.type('Plain and ')
    await page.keyboard.press('Control+b')
    await page.keyboard.type('bold')

    const columns = canvas.locator('.row-end').last()
    await columns.hover()
    await columns.getByRole('button', { name: '2 columns' }).click()
    await canvas.locator('.column-end').last().getByRole('button', { name: 'Picture' }).click()
    await canvas.locator('.puck-item[data-name=Picture]').click()
    await page
      .locator('.picture-field input[type=file]')
      .last()
      .setInputFiles({ name: 'Visual-upload.png', mimeType: 'image/png', buffer: dot })
    await expect(canvas.locator('.block-image img')).toBeVisible({ timeout: 20_000 })

    await page.getByText('Publish', { exact: true }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Published')
    const saved = await (await request.get(`${url}/api/pages/${id}?depth=1`)).json()
    expect(saved.rows).toHaveLength(3)
    const words = saved.rows[1].columns[0].blocks[0].content.root.children[0].children
    expect(words.map((w: { text: string; format: number }) => [w.text, w.format])).toEqual([
      ['Plain and ', 0],
      ['bold', 1],
    ])
    expect(saved.rows[2].columns).toHaveLength(2)
    expect(saved.rows[2].columns[1].blocks[0].image.alt).toBe('Visual upload')

    // Changing the title under Page settings leaves the layout alone.
    await page.goto(`${url}/admin/collections/pages/${id}`)
    await expect(page.getByRole('link', { name: 'Edit page' })).toBeVisible()
    await expect(page.getByText('Page layout')).toBeHidden()
    await page.locator('#field-title').fill('Visual page renamed')
    await expect(async () => {
      const draft = await (
        await request.get(`${url}/api/pages/${id}?draft=true`, { headers })
      ).json()
      expect(draft.title).toBe('Visual page renamed')
      expect(draft.rows).toHaveLength(3)
    }).toPass()
    await request.delete(`${url}/api/media?where[alt][equals]=Visual upload`, { headers })
  })
})
