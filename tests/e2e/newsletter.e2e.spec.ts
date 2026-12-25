import { expect, test } from '@playwright/test'

import { login } from '../helpers/login'
import { pick } from '../helpers/pick'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

const url = 'http://localhost:3000'
const writer = { email: 'writer@example.com', password: 'test' }
const subject = 'E2E newsletter'
const shots = process.env.SHOTS

test.describe('Newsletter', () => {
  test.use({ actionTimeout: 15_000 })
  test.beforeAll(() => seedTestUser(writer))
  test.afterAll(() => cleanupTestUser(writer))

  test('is written in the page editor, and looked at before it is sent', async ({ page }) => {
    test.setTimeout(150_000)
    await login({ page, user: writer })
    const clear = async () => {
      await page.request.delete(`${url}/api/newsletters?where[title][equals]=${subject}`)
      await page.request.delete(`${url}/api/customers?where[email][equals]=e2e-news@example.com`)
    }
    await clear()
    await page.request.post(`${url}/api/customers`, {
      data: { name: 'Nora News', email: 'e2e-news@example.com', newsletter: true },
    })

    await page.goto(`${url}/admin/collections/newsletters/create`)
    await page.locator('#field-title').fill(subject)
    await page.locator('#action-save').click()
    await page.waitForURL(/newsletters\/\d+/)
    const id = page.url().match(/\d+$/)![0]
    await page.getByRole('link', { name: 'Write it' }).click()

    const paper = page.frameLocator('iframe').first()
    // The editor marks everything on the paper as disabled, although it can be pressed.
    // A press before the editor is ready does nothing.
    const tiles = page.locator('.tiles button strong')
    await expect(async () => {
      if (!(await tiles.count())) {
        await paper.getByLabel('Add to this box').click({ force: true, timeout: 2000 })
      }
      await expect(tiles.first()).toBeVisible({ timeout: 2000 })
    }).toPass({ timeout: 30_000 })
    // Only what an email can hold.
    await expect(tiles).toHaveText([...['Text', 'Pictures', 'Button', 'File', 'Coming events']])
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await paper.locator('.ProseMirror').click({ force: true })
    await page.keyboard.type('Hello from the oven')
    await paper.getByTitle('Add', { exact: true }).click({ force: true })
    await page.getByRole('button', { name: 'Button', exact: true }).click()
    await expect(paper.getByText('Contact me')).toBeVisible()
    if (shots) await page.screenshot({ path: `${shots}/newsletter-editor.png` })
    await page.getByRole('button', { name: 'Check and send' }).click()
    await page.waitForURL(new RegExp(`/admin/collections/newsletters/${id}`))

    const email = page.frameLocator('.newsletter-look')
    await expect(email.getByText('Hello from the oven')).toBeVisible()
    await expect(email.getByRole('link', { name: 'Contact me' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Send to \d+ p/ })).toBeDisabled()
    await expect(page.getByText('no email account')).toBeVisible()
    if (shots) await page.screenshot({ path: `${shots}/newsletter-send.png`, fullPage: true })
    // Saving the subject leaves what was written.
    await page.locator('#field-title').fill(`${subject} `)
    await page.locator('#action-save').click()
    await expect(page.locator('.payload-toast-container')).toContainText('success')
    const { rows } = await (await page.request.get(`${url}/api/newsletters/${id}`)).json()
    expect(rows[0].columns[0].blocks).toHaveLength(2)

    // The link at its end asks, and then takes them off.
    const look = await (await page.request.get(`${url}/api/newsletters/${id}/email`)).text()
    const stop = look.match(/href="([^"]+newsletter\/stop[^"]+)"/)![1].replace(/&amp;/g, '&')
    await page.goto(stop)
    await page.getByRole('button', { name: 'Yes, stop it' }).click()
    await expect(page.getByText('will not get the newsletter')).toBeVisible()
    await page.goto(`${url}/newsletter/stop?person=1`)
    await expect(page.getByText('This link does not work')).toBeVisible()

    await page.request.delete(`${url}/api/newsletters/${id}`)
    await clear()
  })

  test('people are tagged, and a newsletter is for a tag', async ({ page }) => {
    test.setTimeout(120_000)
    await login({ page, user: writer })
    const [name, email] = ['E2E tag', 'e2e-tag@example.com']
    const clear = async () => {
      await page.request.delete(`${url}/api/newsletters?where[title][equals]=${name}`)
      await page.request.delete(`${url}/api/customers?where[email][equals]=${email}`)
      await page.request.delete(`${url}/api/tags?where[name][equals]=${name}`)
    }
    await clear()
    await page.request.post(`${url}/api/customers`, {
      data: { name: 'Tara Tagged', email, newsletter: true },
    })
    await page.goto(`${url}/admin/collections/customers`)
    await page.getByRole('link', { name: 'Tags', exact: true }).click()
    await page.waitForURL(/collections\/tags/)
    await page.goto(`${url}/admin/collections/tags/create`)
    await page.locator('#field-name').fill(name)
    await page.locator('#action-save').click()
    await page.waitForURL(/tags\/\d+/)
    await page.getByRole('searchbox', { name: 'Find a customer' }).fill('tara')
    await page.getByRole('checkbox', { name: /Tara Tagged/ }).check()
    await expect(page.getByText('Tara Tagged has this tag.')).toBeVisible()
    if (shots) await page.screenshot({ path: `${shots}/tag.png` })

    await page.goto(`${url}/admin/collections/newsletters/create`)
    // First, as nothing else may change just then: see "Known problems" in docs/TODO.md.
    await pick(page.locator('#field-audience'), 'Only those with some tags')
    await page.locator('#field-tags .rs__control').click()
    await page.getByRole('option', { name }).click()
    await page.locator('#field-title').fill(name)
    await page.locator('#action-save').click()
    await page.waitForURL(/newsletters\/\d+/)
    await expect(page.getByText('1 person with these tags signed up for it.')).toBeVisible()
    await clear()
  })

  test('strangers see none of it', async ({ request }) => {
    for (const path of ['', '/1/email', '/1/status']) {
      expect([401, 403]).toContain((await request.get(`${url}/api/newsletters${path}`)).status())
    }
    expect((await request.post(`${url}/api/newsletters/1/send`)).status()).toBe(401)
    expect((await request.get(`${url}/api/newsletters/1/readers`)).status()).toBe(401)
    for (const method of ['get', 'post'] as const) {
      expect((await request[method](`${url}/api/tags/1/people`)).status()).toBe(401)
    }
    expect((await request.get(`${url}/visual-editor/newsletters/1`)).status()).toBe(404)
  })
})
