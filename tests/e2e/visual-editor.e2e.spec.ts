import { expect, test, type APIRequestContext, type Locator } from '@playwright/test'
import sharp from 'sharp'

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
    // They are a tree that follows the site menu.
    await expect(page.locator('.page-tree summary').filter({ hasText: 'SERVICES' })).toBeVisible()
    await expect(
      page.locator('.page-tree summary').filter({ hasText: 'Not in the menu' }),
    ).toBeVisible()
    await page.getByRole('searchbox', { name: 'Find a page' }).fill('visual-test')
    await page.getByRole('link', { name: 'Visual page' }).click()

    const canvas = page.frameLocator('iframe#preview-frame')
    const heading = canvas.getByRole('heading', { name: 'Old words' })
    await expect(heading).toBeVisible({ timeout: 60_000 })
    // The whole page is there, looking as it does on the site.
    await expect(canvas.getByRole('banner')).toBeVisible()
    await expect(canvas.getByRole('contentinfo')).toBeVisible()
    await expect(heading).toHaveCSS('color', 'rgb(83, 53, 55)')
    // The settings are there before anything is picked, so the page does not jump about.
    const hint = page.getByText('Click something on the page to change it.')
    await expect(hint.filter({ visible: true })).toBeVisible()
    const width = (await page.locator('iframe#preview-frame').boundingBox())!.width
    await heading.click()
    await expect(page.getByLabel('Text style').filter({ visible: true })).toHaveValue(
      '2/heading/normal',
    )
    expect((await page.locator('iframe#preview-frame').boundingBox())!.width).toBe(width)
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

  test('pictures are centred when alone, and spaced as chosen', async ({ page, request }) => {
    const tall = await sharp({
      create: { width: 200, height: 400, channels: 3, background: '#a67' },
    })
      .png()
      .toBuffer()
    const uploaded = await request.post(`${url}/api/media`, {
      headers,
      multipart: {
        file: { name: 'Visual-tall.png', mimeType: 'image/png', buffer: tall },
        _payload: JSON.stringify({ alt: 'Visual tall' }),
      },
    })
    const picture = { image: (await uploaded.json()).doc.id }
    const gallery = (images: unknown[], gap?: string) => ({
      columns: [{ blocks: [{ blockType: 'gallery', gap, images }] }],
    })
    const made = await request.post(`${url}/api/pages`, {
      headers,
      data: {
        title: 'Visual pictures',
        slug: 'visual-pictures',
        _status: 'published',
        rows: [gallery([picture]), gallery([picture, picture], 'large')],
      },
    })
    expect(made.ok(), await made.text()).toBe(true)

    await page.goto(`${url}/visual-pictures`)
    const room = page.locator('.block-gallery').first()
    await expect(room.locator('img')).toBeVisible()
    const [outer, alone] = [await room.boundingBox(), await room.locator('img').boundingBox()]
    expect(alone!.width).toBeLessThan(outer!.width)
    expect(alone!.x + alone!.width / 2).toBeCloseTo(outer!.x + outer!.width / 2, 0)

    const pair = page.locator('.block-gallery').last().locator('img')
    const [first, second] = [await pair.first().boundingBox(), await pair.last().boundingBox()]
    expect(second!.x - (first!.x + first!.width)).toBeCloseTo(48, 0)
    await request.delete(`${url}/api/media?where[alt][equals]=Visual tall`, { headers })
  })

  test('a carousel holds what is put in each slide, and moves', async ({ page, request }) => {
    test.setTimeout(150_000)
    const made = await request.post(`${url}/api/pages`, {
      headers,
      data: {
        title: 'Visual carousel',
        slug: 'visual-carousel',
        _status: 'published',
        rows: [{ columns: [{ blocks: [] }] }],
      },
    })
    const pageId = (await made.json()).doc.id
    await login({ page, user: editor })
    await page.goto(`${url}/visual-editor/${pageId}`)
    const canvas = page.frameLocator('iframe#preview-frame')
    const dialog = page.getByRole('dialog')
    const tile = (name: string) => dialog.getByRole('button', { name, exact: true })
    const slides = canvas.locator('.carousel-slide')

    await canvas.locator('.column').first().click({ timeout: 60_000 })
    await tile('Carousel').click()
    await expect(slides).toHaveCount(3)

    // They are in one line, as on the site.
    const tops = async () =>
      new Set(await slides.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top))).size
    expect(await tops()).toBe(1)

    // Clicking a slide only picks it, so that it can be removed without a chooser in the way.
    await slides.first().click({ position: { x: 10, y: 8 } })
    await expect(canvas.getByTitle('Remove slide', { exact: true })).toBeVisible()
    await expect(dialog).toHaveCount(0)

    // The + in an empty slide asks what goes in it, and offers only what suits a slide.
    await slides.first().getByRole('button', { name: 'Add to this slide' }).click()
    await expect(dialog.locator('.tiles button')).toHaveCount(3)
    await tile('Card').click()
    await expect(slides.first().locator('.block-features li')).toHaveCount(1)

    await canvas.getByTitle('Add a slide', { exact: true }).click()
    await expect(slides).toHaveCount(4)
    expect(await tops()).toBe(1)
    await canvas.getByTitle('Remove slide', { exact: true }).click()
    await expect(slides).toHaveCount(3)

    await slides.nth(1).getByRole('button', { name: 'Add to this slide' }).click()
    await tile('Text').click()
    await slides.nth(1).locator('.ProseMirror').click()
    await page.keyboard.type('Second slide words')

    await page.getByText('Publish', { exact: true }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Published')
    const saved = await (await request.get(`${url}/api/pages/${pageId}?depth=0`)).json()
    const carousel = saved.rows[0].columns[0].blocks[0]
    expect(carousel.blockType).toBe('carousel')
    expect(carousel.slides).toHaveLength(3)
    expect(carousel.slides[0].blocks[0].blockType).toBe('features')

    const show = async (changes: object) => {
      await request.patch(`${url}/api/pages/${pageId}`, {
        headers,
        data: {
          _status: 'published',
          rows: [{ columns: [{ blocks: [{ ...carousel, perView: '1', ...changes }] }] }],
        },
      })
      await page.goto(`${url}/visual-carousel`)
    }
    const track = page.locator('.carousel-track')
    const at = () => track.evaluate((element) => element.scrollLeft)
    const next = page.getByRole('button', { name: 'Next slide' })

    await show({ auto: 'fast', arrows: 'below' })
    // Slides with nothing in them are left out.
    await expect(page.locator('.carousel-slide')).toHaveCount(2)
    // It moves by itself.
    await expect.poll(at, { timeout: 8000 }).toBeGreaterThan(100)
    await page.getByRole('button', { name: 'Pause' }).click()
    // And by hand, going round at the end.
    await page.getByRole('button', { name: 'Previous slide' }).click()
    await expect.poll(at).toBeLessThan(5)
    await next.click()
    await expect.poll(at).toBeGreaterThan(100)
    expect((await next.boundingBox())!.y).toBeGreaterThan((await track.boundingBox())!.y + 50)

    // Buttons over the slides, at a chosen size.
    const picture = (await (await request.get(`${url}/api/media?limit=1&sort=-height`)).json())
      .docs[0]
    if (picture) {
      carousel.slides[1].blocks = [{ blockType: 'gallery', images: [{ image: picture.id }] }]
    }
    await show({ auto: 'off', arrows: 'inside', height: 300, width: 50 })
    const box = (await track.boundingBox())!
    expect(box.height).toBeCloseTo(300, 0)
    const room = (await page.locator('.column').first().boundingBox())!
    expect(box.width).toBeCloseTo(room.width / 2, 0)
    const button = (await next.boundingBox())!
    expect(button.y).toBeGreaterThan(box.y)
    expect(button.y + button.height).toBeLessThan(box.y + box.height)

    // Buttons over the slides do not stop them being picked in the editor.
    await page.goto(`${url}/visual-editor/${pageId}`)
    const strip = slides.first()
    // Again until the editor, which is still waking up, takes the click.
    await expect(async () => {
      await strip.click({ position: { x: 10, y: 8 } })
      await expect(canvas.getByTitle('Remove slide', { exact: true })).toBeVisible({
        timeout: 2000,
      })
    }).toPass({ timeout: 60_000 })
    const [outer, label] = await strip.evaluate((e) => [
      e.getBoundingClientRect().height,
      e.querySelector('.puck-items')!.getBoundingClientRect().top - e.getBoundingClientRect().top,
    ])
    expect(outer).toBeCloseTo(300, 0)
    expect(label).toBeGreaterThan(15)
    // Nothing in a slide of a set height spills out of it.
    const spill = await slides.evaluateAll((all) =>
      Math.max(...all.map((e) => e.scrollHeight - e.clientHeight)),
    )
    expect(spill).toBeLessThanOrEqual(1)

    await show({ auto: 'off', arrows: 'none' })
    await expect(page.locator('.carousel-slide')).toHaveCount(2)
    await expect(page.locator('.block-carousel button')).toHaveCount(0)
  })

  test('boxes are added and removed from the bar over the one that is clicked', async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000)
    await login({ page, user: editor })
    await page.goto(`${url}/visual-editor/${id}`)
    const canvas = page.frameLocator('iframe#preview-frame')
    const bar = (name: string) => canvas.getByTitle(name, { exact: true })
    const rows = canvas.locator('main section.row')
    // Puts something in the box that is picked, from the chooser.
    const tile = (what: string) =>
      page.getByRole('dialog').getByRole('button', { name: what, exact: true })
    const add = async (what: string) => {
      await bar('Add').click()
      await tile(what).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    // Clicking an empty box asks straight away what to put in it.
    const fill = async (box: Locator, what: string) => {
      await box.click()
      await tile(what).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    const empty = canvas.locator('.column:not(:has(.puck-item))')
    const heading = canvas.locator('.puck-item[data-name=Heading]')
    await expect(heading).toBeVisible({ timeout: 60_000 })
    // Nothing is offered until something is clicked.
    await expect(bar('Add')).toHaveCount(0)

    await heading.click()
    // Rows and columns come straight from the bar, with nothing to choose.
    await bar('Add a row below').click()
    await expect(rows).toHaveCount(2)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await fill(empty, 'Text')
    await canvas.locator('.ProseMirror').last().click()
    await page.keyboard.type('Plain and ')
    await page.keyboard.press('Control+b')
    await page.keyboard.type('bold')
    // Size and lettering are one choice, and there is no second menu of headings.
    await page
      .getByLabel('Text style')
      .filter({ visible: true })
      .selectOption({ label: 'Subheading' })
    await expect(page.getByTitle(/heading/i)).toHaveCount(0)

    await bar('Add a row below').click()
    await empty.click()
    // Closing the chooser leaves the box picked, with its bar.
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await bar('Add a column on the right').click()
    await expect(rows.nth(2).locator('.column-half')).toHaveCount(2)
    await fill(empty.last(), 'Pictures')
    await page
      .locator('.picture-field input[type=file]')
      .last()
      .setInputFiles({ name: 'Visual-upload.png', mimeType: 'image/png', buffer: dot })
    await expect(canvas.locator('.block-gallery img')).toBeVisible({ timeout: 20_000 })
    // A little can be trimmed off, without changing the picture itself.
    await page.getByRole('button', { name: 'Crop' }).filter({ visible: true }).click()
    // The sides are dragged in, as in the media library.
    const box = (await page.locator('.crop .ReactCrop').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + 1)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.2, { steps: 5 })
    await page.mouse.up()
    await page.getByRole('button', { name: 'Done' }).click()
    const frame = canvas.locator('.block-gallery .cropped')
    await expect(frame).toBeVisible()
    expect((await frame.boundingBox())!.height).toBeGreaterThan(100)

    await page.getByText('Publish', { exact: true }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Published')
    const saved = await (await request.get(`${url}/api/pages/${id}?depth=1`)).json()
    expect(saved.rows).toHaveLength(3)
    const words = saved.rows[1].columns[0].blocks[0].content.root.children[0].children
    expect(words.map((w: { text: string; format: number }) => [w.text, w.format])).toEqual([
      ['Plain and ', 0],
      ['bold', 1],
    ])
    expect(saved.rows[1].columns[0].blocks[0]).toMatchObject({ font: 'heading', size: 'normal' })
    expect(saved.rows[2].columns).toHaveLength(2)
    expect(saved.rows[2].columns[1].blocks[0].images[0].image.alt).toBe('Visual upload')
    const [top, ...others] = saved.rows[2].columns[1].blocks[0].images[0].crop.split(',')
    expect(Number(top)).toBeGreaterThan(17)
    expect(Number(top)).toBeLessThan(23)
    expect(others).toEqual(['0', '0', '0'])

    // Take a column away again, and the one left has the whole row.
    const last = rows.last()
    await empty.first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await bar('Remove column').click()
    await expect(last.locator('.column')).toHaveCount(1)
    await expect(last.locator('.column')).toHaveClass(/column-full/)

    // A column is added on either side of the one that is clicked.
    await canvas.locator('.puck-item[data-name=Pictures]').click()
    await bar('Add a column on the left').click()
    await expect(last.locator('.column-half')).toHaveCount(2)
    await expect(last.locator('.column').first().locator('.puck-item')).toHaveCount(0)
    await bar('Add a column on the right').click()
    await expect(last.locator('.column-third')).toHaveCount(3)

    // A row with one column left is removed as a whole, and one can go above.
    await rows.nth(1).locator('.puck-item').click()
    await bar('Add a row above').click()
    await expect(rows).toHaveCount(4)
    await empty.first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await bar('Remove row').click()
    await expect(rows).toHaveCount(3)

    // The other things the pages are made of can be added too. Tables are not offered.
    await rows.nth(1).locator('.puck-item').click()
    await bar('Add').click()
    await expect(tile('Table')).toHaveCount(0)
    await tile('Button').click()
    await expect(canvas.getByRole('link', { name: 'Contact me' })).toBeVisible()
    await add('Cards')
    await expect(canvas.locator('.block-features.boxes li')).toHaveCount(3)
    await add('Questions and answers')
    await expect(canvas.getByText('Your question')).toBeVisible()
    await add('Customer comments')
    await page.getByText('Publish', { exact: true }).click()
    await expect(page.locator('span[role=status]')).toHaveText('Published')
    const after = await (await request.get(`${url}/api/pages/${id}?depth=0`)).json()
    expect(after.rows[1].columns[0].blocks.map((b: { blockType: string }) => b.blockType)).toEqual(
      expect.arrayContaining(['button', 'features', 'faq', 'testimonials']),
    )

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
