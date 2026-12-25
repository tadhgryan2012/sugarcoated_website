import fs from 'fs'
import { test, expect, type Page } from '@playwright/test'
import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'
import { oldAddresses } from '../../src/lib/oldAddresses'
import { heading } from '../helpers/heading'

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
    for (const path of ['/cakeschool/foo/', '/cakeschool/no-such-post/']) {
      const response = await page.goto(url + path)

      expect(response!.status(), path).toBe(404)
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()
    }
  })

  test('other routes still resolve', async ({ request }) => {
    for (const path of [
      '/admin',
      '/api/users/me',
      '/api/globals/header',
      '/sitemap.xml',
      '/shop',
    ]) {
      expect((await request.get(url + path)).status(), path).toBe(200)
    }
  })

  test('the newsletter box signs people up', async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' })
    const footer = page.getByRole('contentinfo')

    await footer
      .getByRole('textbox', { name: 'Subscribe to my newsletter' })
      .fill('someone@example.com')
    await footer.getByRole('button', { name: 'Subscribe' }).click()
    await expect(footer.getByText('you are signed up')).toBeVisible()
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

  test('home shows the welcome, 3 cards and the testimonials', async ({ page }) => {
    await page.goto(url)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toContainText('Made For You')
    await expect(main.locator('.box-card')).toHaveCount(3)
    await expect(main.getByRole('link', { name: 'Learn more' })).toHaveCount(4)
    await expect(main.getByRole('heading', { name: 'Testimonials' })).toBeVisible()
    await expect(main.locator('.carousel-slide')).toHaveCount(6)
    // The whole card is the link.
    await main.locator('.box-card img').first().click({ force: true })
    await expect(page).toHaveURL(/\/weddings\/?$/)
  })

  test('the home page is a page like the others, that cannot be deleted', async ({
    page,
    request,
  }) => {
    const login = await request.post(`${url}/api/users/login`, { data: editor })
    const headers = { Authorization: `JWT ${(await login.json()).token}` }
    const found = await request.get(`${url}/api/pages?where[slug][equals]=home&depth=0`)
    const home = (await found.json()).docs[0]

    expect((await request.delete(`${url}/api/pages/${home.id}`, { headers })).ok()).toBe(false)
    const moved = await request.patch(`${url}/api/pages/${home.id}`, {
      headers,
      data: { slug: 'elsewhere' },
    })
    expect(moved.ok()).toBe(false)

    await page.goto(`${url}/home`)
    await expect(page).toHaveURL(`${url}/`)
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

test.describe('Copied pages', () => {
  for (const { path, title, headings } of [
    {
      path: '/weddings/',
      title: 'Weddings',
      headings: ['Bespoke Wedding Cakes', 'Wedding Cake Gallery', 'Contact Questionnaire'],
    },
    {
      path: '/celebration-cakes/',
      title: 'Celebration cakes',
      headings: ['Special days deserve a special cake!', 'Flavours', 'Contact Questionnaire'],
    },
  ]) {
    test(`${path} shows its content and fits a phone`, async ({ page }) => {
      await page.setViewportSize(phoneViewport)
      const response = await page.goto(url + path)

      expect(response?.status()).toBe(200)
      await expect(page).toHaveTitle(title)
      for (const name of headings) {
        await expect(
          page.getByRole('main').getByRole('heading', { name, exact: true }),
        ).toBeVisible()
      }
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width).toBe(phoneViewport.width)
    })
  }

  /** Every copied page, with its main heading on the live site. */
  const mainHeadings: Record<string, string> = {
    '/weddings': 'Bespoke Wedding Cakes',
    '/celebration-cakes': 'Special days deserve a special cake!',
    '/birthday-parties-camps-classes': 'Party Options & Prices',
    '/adults-classes': 'Private Baking & Cake Decorating Workshops',
    '/school-sugarcraft-workshops': 'School Sugarcraft Workshops',
    '/corporate-enquiry': 'Corporate Baking & Sugarcraft Experiences',
    '/contact': 'Contact',
    '/about-me':
      'I’m Lisa and happiest when sprinkled in icing sugar hence the name - "Sugarcoated"!',
    '/testimonials': 'Testimonials',
    '/childrens-corner': 'Kid’s Corner',
    '/all-events': 'Upcoming Workshops & Events',
    '/carved-turtle-cake-free-workshop': 'Carved cakes are not as scary as you think',
    '/hero-cake-workshop': 'Create Any Celebration Cake With Ease',
    '/free-cupcake-decorating-workshop-registration':
      'Free Cupcake Decorating Workshop Registration',
    '/privacy-policy-2': '1. Information We Collect',
    '/membership-waitlist-form': 'Membership Waitlist Form',
    '/welcome-to-our-cake-decorating-community': 'Welcome to Our Cake Decorating Community!',
    '/recipes': 'Recipes',
    '/sugarcoated-recipes': 'Let’s Cook, Create, and Stay Organised!',
    '/cake-decoration-guides': 'Cake Decoration Guides',
    '/business-resources': 'Business Resources',
  }

  test('every page path in scope returns 200 and shows its live main heading', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize(phoneViewport)
    for (const [path, name] of Object.entries(mainHeadings)) {
      const response = await page.goto(url + path)
      expect(response!.status(), path).toBe(200)
      const heading = page.getByRole('main').getByRole('heading', { name, exact: true })
      await expect(heading, path).toBeVisible()
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, path).toBe(phoneViewport.width)
    }
  })

  test('the questions page, which has no heading, opens an answer', async ({ page }) => {
    const response = await page.goto(`${url}/faq`)
    expect(response!.status()).toBe(200)
    const guide = page.getByRole('main').getByRole('img').first()
    await expect(guide).toBeHidden()
    await page.getByText('How much cake do I need?').click()
    await expect(guide).toBeVisible()
  })

  test('the terms, which have no heading, are shown', async ({ page }) => {
    const response = await page.goto(`${url}/terms-and-conditions`)
    expect(response!.status()).toBe(200)
    await expect(page.getByRole('main')).toContainText('Please take the time to read the terms')
  })

  test('a page for one event has its own banner instead of the menu', async ({ page }) => {
    await page.goto(`${url}/hero-cake-workshop`)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.getByRole('banner')).toBeHidden()
    await expect(page.getByRole('contentinfo')).toBeHidden()
    await page.goto(`${url}/recipes`)
    await expect(page.getByRole('banner')).toBeVisible()
  })

  test('pages for members show the notice, and no downloads or videos', async ({ page }) => {
    for (const path of ['/childrens-corner', '/business-resources', '/cake-decoration-guides']) {
      await page.goto(url + path)
      const main = page.getByRole('main')
      await expect(main, path).toContainText('You must be a member to access this content.')
      await expect(main.locator('a[href$=".pdf"], a[href*="youtu"], iframe'), path).toHaveCount(0)
    }
  })

  test('the enquiry addresses lead to the page that holds the form', async ({ page }) => {
    for (const [old, now] of [
      ['/wedding-cake-enquiry', '/weddings'],
      ['/celebration-cake-enquiry', '/celebration-cakes'],
      ['/party-enquiry', '/birthday-parties-camps-classes'],
    ]) {
      await page.goto(url + old)
      expect(new URL(page.url()).pathname, old).toBe(now)
      await expect(page.getByRole('main').locator('form.block-form')).toBeVisible()
    }
  })

  test('a download button opens its PDF', async ({ page, request }) => {
    await page.goto(`${url}/corporate-enquiry`)
    const link = page.getByRole('main').locator('a[href$=".pdf"]').first()
    const file = await request.get(url + (await link.getAttribute('href')))
    expect(file.status()).toBe(200)
    expect(file.headers()['content-type']).toContain('application/pdf')
  })

  test('gallery tabs change the pictures', async ({ page }) => {
    await page.goto(`${url}/celebration-cakes`, { waitUntil: 'networkidle' })
    // The one with tabs; the flavours have a picture each.
    const pictures = page.locator('.block-gallery:has(.tabs) li')

    await expect(pictures).toHaveCount(8)
    await page.getByRole('button', { name: 'Adult Birthday' }).click()
    await expect(pictures).toHaveCount(9)
  })
})

test.describe('Content pages', () => {
  const author = { email: 'author@example.com', password: 'test' }
  const longWord = 'Supercalifragilisticexpialidocious'.repeat(4)
  let headers: Record<string, string>

  const column = (...blocks: object[]) => ({ width: 'half', blocks })

  test.beforeAll(async ({ request }) => {
    await seedTestUser(author)
    const login = await request.post(`${url}/api/users/login`, { data: author })
    headers = { Authorization: `JWT ${(await login.json()).token}` }

    // Left over if an earlier run was stopped.
    for (const collection of ['pages', 'posts', 'forms']) {
      await request.delete(`${url}/api/${collection}?where[title][like]=E2E`, { headers })
    }
    const create = async (collection: string, data: object) => {
      const response = await request.post(`${url}/api/${collection}`, { headers, data })
      expect(response.ok(), await response.text()).toBe(true)
    }

    const form = await request.post(`${url}/api/forms`, {
      headers,
      data: {
        title: 'E2E form',
        submitLabel: 'Send',
        fields: [
          { label: 'Your name', type: 'text', required: true },
          { label: longWord, type: 'select', options: longWord },
          { label: 'Date', type: 'date' },
          { label: 'I agree', type: 'checkbox' },
        ],
      },
    })
    expect(form.ok(), await form.text()).toBe(true)
    const formId = (await form.json()).doc.id

    await create('pages', {
      title: 'E2E page',
      slug: 'e2e/page',
      description: 'An end to end page',
      _status: 'published',
      rows: [
        { columns: [column(heading('Left side', '1')), column(heading('Right side'))] },
        {
          background: 'pink',
          columns: [
            column(
              heading(longWord),
              { blockType: 'button', label: longWord, href: `https://example.com/${longWord}` },
              { blockType: 'faq', items: [{ question: longWord, answer: longWord }] },
            ),
            column({ blockType: 'form', form: formId }),
          ],
        },
      ],
    })
    await create('pages', { title: 'E2E draft', slug: 'e2e-draft', _status: 'draft' })
    const words = (text: string) => ({ blocks: [heading(text)] })
    await create('posts', {
      title: 'E2E post',
      slug: 'blog/e2e-post',
      date: '2026-01-05T00:00:00.000Z',
      excerpt: 'A short introduction',
      rows: [
        { columns: [words('Usual space')] },
        { spacing: 'large', columns: [words('Large space')] },
        { background: 'pink', edge: 'clouds', columns: [words('Under clouds')] },
      ],
      _status: 'published',
    })
    await create('posts', {
      title: 'E2E draft post',
      slug: 'blog/e2e-draft-post',
      date: '2026-01-06T00:00:00.000Z',
      _status: 'draft',
    })
    await create('posts', {
      title: 'E2E cake school post',
      slug: 'cakeschool/e2e-post',
      date: '2026-01-07T00:00:00.000Z',
      category: 'cakeschool',
      _status: 'published',
    })
  })

  test.afterAll(async ({ request }) => {
    for (const collection of ['pages', 'posts']) {
      await request.delete(`${url}/api/${collection}?where[title][like]=E2E`, { headers })
    }
    await cleanupTestUser(author)
  })

  test('the Hide from search engines box asks search engines to leave it out', async ({
    page,
    request,
  }) => {
    const create = async (collection: string, data: object) => {
      const response = await request.post(`${url}/api/${collection}`, { headers, data })
      expect(response.ok(), await response.text()).toBe(true)
    }
    const hidden = { hideFromSearch: true }
    await create('pages', {
      title: 'E2E hidden',
      slug: 'e2e-hidden',
      _status: 'published',
      ...hidden,
    })
    await create('posts', {
      title: 'E2E hidden post',
      slug: 'cakeschool/e2e-hidden-post',
      date: '2026-01-08T00:00:00.000Z',
      category: 'cakeschool',
      _status: 'published',
      ...hidden,
    })
    await create('products', {
      name: 'E2E hidden product',
      slug: 'e2e-hidden-product',
      sells: 'item',
      ...hidden,
    })

    const robots = page.locator('meta[name="robots"]')
    for (const path of [
      '/e2e-hidden',
      '/cakeschool/e2e-hidden-post',
      '/product/e2e-hidden-product',
    ]) {
      // Still open to anyone with the link.
      expect((await page.goto(url + path))!.status(), path).toBe(200)
      await expect(robots, path).toHaveAttribute('content', 'noindex')
    }
    for (const path of ['/blog/e2e-post', '/weddings']) {
      await page.goto(url + path)
      await expect(robots, path).toHaveCount(0)
    }
    await request.delete(`${url}/api/products?where[slug][equals]=e2e-hidden-product`, { headers })
  })

  const box = async (page: Page, name: string) =>
    (await page.getByRole('heading', { name }).boundingBox())!

  test('a page sets its title and description', async ({ page }) => {
    const response = await page.goto(`${url}/e2e/page/`)

    expect(response!.status()).toBe(200)
    await expect(page).toHaveURL(`${url}/e2e/page`)
    await expect(page).toHaveTitle('E2E page')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'An end to end page',
    )
  })

  test('a post is shown at its address', async ({ page }) => {
    await page.goto(`${url}/blog/e2e-post`)

    await expect(page).toHaveTitle('E2E post')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('E2E post')
    await expect(main.getByText('January 5, 2026')).toBeVisible()
  })

  test('the list of posts leaves out drafts and cake school posts', async ({ page }) => {
    await page.goto(`${url}/blog`)
    const titles = page.getByRole('main').getByRole('article').getByRole('heading')

    await expect(titles.filter({ hasText: 'E2E post' })).toHaveCount(1)
    await expect(titles.filter({ hasText: 'E2E draft post' })).toHaveCount(0)
    await expect(titles.filter({ hasText: 'E2E cake school post' })).toHaveCount(0)
  })

  test("a post's rows keep their space above and below, and their clouds", async ({ page }) => {
    await page.goto(`${url}/blog/e2e-post`)
    const rows = page.getByRole('main').locator('.row')
    const padding = (side: 'paddingTop' | 'paddingBottom') =>
      rows.evaluateAll((all, side) => all.map((row) => getComputedStyle(row)[side]), side)

    expect(await padding('paddingTop')).toEqual(['0px', '90px', '170px'])
    expect(await padding('paddingBottom')).toEqual(['0px', '90px', '0px'])
  })

  test('drafts, capitals and unknown paths show not found inside the site', async ({ page }) => {
    for (const path of ['/e2e-draft', '/E2E/Page', '/e2e', '/nothing-here', '/a/b/c']) {
      const response = await page.goto(url + path)

      expect(response!.status(), path).toBe(404)
      await expect(page.getByRole('main').getByText('Page not found')).toBeVisible()
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()
    }
  })

  test('columns sit side by side on a computer and stack at 390px', async ({ page }) => {
    await page.goto(`${url}/e2e/page`)
    let left = await box(page, 'Left side')
    let right = await box(page, 'Right side')
    expect(right.x).toBeGreaterThan(left.x + 100)
    expect(Math.abs(right.y - left.y)).toBeLessThan(40)

    await page.setViewportSize(phoneViewport)
    left = await box(page, 'Left side')
    right = await box(page, 'Right side')
    expect(right.x).toBe(left.x)
    expect(right.y).toBeGreaterThanOrEqual(left.y + left.height)
  })

  test('very long words do not scroll sideways', async ({ page }) => {
    for (const viewport of [phoneViewport, { width: 768, height: 900 }]) {
      await page.setViewportSize(viewport)
      await page.goto(`${url}/e2e/page`, { waitUntil: 'networkidle' })
      await page.getByRole('main').locator('summary').click()
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, `${viewport.width}px`).toBeLessThanOrEqual(viewport.width)
    }
  })

  test('a form that is sent is kept for the admin to read', async ({ page, request }) => {
    await page.goto(`${url}/contact`)
    const form = page.getByRole('main').locator('form')
    for (const box of await form.locator('input[required], textarea[required]').all()) {
      const type = await box.getAttribute('type')
      if (type === 'checkbox') await box.check()
      else await box.fill(type === 'email' ? 'visitor-e2e@example.com' : 'Form e2e')
    }
    for (const list of await form.locator('select').all()) await list.selectOption({ index: 1 })
    await form.locator('button[type=submit]').click()
    await expect(form.getByRole('status')).toContainText('Thank you')

    const reader = { email: 'entries-e2e@example.com', password: 'test' }
    await seedTestUser(reader)
    const login = await request.post(`${url}/api/users/login`, { data: reader })
    const headers = { Authorization: `JWT ${(await login.json()).token}` }
    const where = 'where[summary][like]=e2e'
    const kept = await request.get(`${url}/api/form-entries?${where}`, { headers })
    expect((await kept.json()).totalDocs).toBe(1)
    // The page's own connection is not signed in.
    expect((await page.request.get(`${url}/api/form-entries`)).status()).toBe(403)
    await request.delete(`${url}/api/form-entries?${where}`, { headers })
    await cleanupTestUser(reader)
  })
})

test.describe('Blog', () => {
  const posts = fs
    .readdirSync('src/seed/content/posts')
    .map((name) => JSON.parse(fs.readFileSync(`src/seed/content/posts/${name}`, 'utf8')))
  const newestFirst = posts
    .filter((post) => post.category === 'blog')
    .sort((a, b) => b.date.localeCompare(a.date))

  test('blog lists posts newest first', async ({ page }) => {
    const response = await page.goto(`${url}/blog`)

    expect(response!.status()).toBe(200)
    await expect(page).toHaveTitle('Blog')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Blog')
    expect(newestFirst).toHaveLength(12)
    // Another test file writes posts of its own while this one runs.
    const listed = main
      .getByRole('article')
      .getByRole('heading')
      .filter({ hasNotText: /^Preview/ })
    await expect(listed).toHaveText(newestFirst.map((post) => post.title))
    const first = main.getByRole('article').filter({ hasNotText: 'Preview' }).first()
    await expect(first.getByText('October 28, 2025')).toBeVisible()
    await expect(first.getByText('Lisa Ryan')).toBeVisible()
    await first.getByRole('link', { name: 'Read more' }).click()
    await expect(page).toHaveURL(`${url}/${newestFirst[0].slug}`)
  })

  test('every post path returns 200 with title and date', async ({ page }) => {
    test.setTimeout(120_000)
    expect(posts).toHaveLength(13)
    for (const post of posts) {
      const response = await page.goto(`${url}/${post.slug}`)

      expect(response!.status(), post.slug).toBe(200)
      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(post.title)
      const date = new Date(post.date).toLocaleDateString('en-US', {
        dateStyle: 'long',
        timeZone: 'UTC',
      })
      await expect(main.getByText(date, { exact: true })).toBeVisible()
    }
  })

  test('pictures side by side are as wide as on the live site', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(`${url}/blog/cupcakes-the-fun-underrated-treat-that-deserves-more-love`)
    const columns = page.getByRole('main').locator('.row:has(.column + .column) .column')
    const left = (await columns.nth(0).boundingBox())!
    const right = (await columns.nth(1).boundingBox())!
    expect(left.x).toBe(70)
    expect(right.x + right.width).toBe(1210)
    // Level with each other through their middles.
    expect(Math.abs(right.y + right.height / 2 - (left.y + left.height / 2))).toBeLessThan(1)
  })

  test('posts fit a phone, with their pictures', async ({ page }) => {
    await page.setViewportSize(phoneViewport)
    const cupcakes = 'blog/cupcakes-the-fun-underrated-treat-that-deserves-more-love'
    for (const path of ['blog', cupcakes]) {
      await page.goto(`${url}/${path}`, { waitUntil: 'networkidle' })
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, path).toBe(phoneViewport.width)
    }
    await expect(page.getByRole('main').getByRole('img')).toHaveCount(4)
  })

  test("the trends post has its words and no one else's pictures", async ({ page }) => {
    await page.goto(`${url}/blog/exciting-wedding-cake-trends-for-2025`)
    const main = page.getByRole('main')

    await expect(main.getByText('5. Highly Stylised Statement Cakes')).toBeVisible()
    await expect(main.getByRole('img')).toHaveCount(0)
  })
})

test.describe('Shop', () => {
  const keeper = { email: 'keeper@example.com', password: 'test' }
  let headers: Record<string, string>
  const ids: Record<string, number> = {}

  const products = fs
    .readdirSync('src/seed/content/products')
    .map((name) => JSON.parse(fs.readFileSync(`src/seed/content/products/${name}`, 'utf8')))
    .sort((a, b) => a.position - b.position)

  const words = (...lines: string[]) => ({
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: lines.map((text) => ({
        type: 'paragraph',
        version: 1,
        children: [{ type: 'text', text, version: 1 }],
      })),
    },
  })

  test.beforeAll(async ({ request }) => {
    await seedTestUser(keeper)
    const login = await request.post(`${url}/api/users/login`, { data: keeper })
    headers = { Authorization: `JWT ${(await login.json()).token}` }
    await request.delete(`${url}/api/products?where[name][like]=E2E`, { headers })
    for (const data of [
      // As made before products had addresses.
      { name: 'E2E old', description: 'Typed by hand', price: 12.5 },
      // More work than there is in any week.
      { name: 'E2E too much', slug: 'e2e-too-much', price: 3, hours: 168, notice: 1 },
      { name: 'E2E hidden', slug: 'e2e-hidden', price: 3, hidden: true },
      { name: 'E2E priced', slug: 'e2e-priced', price: 4, details: words('€9.99', 'Fresh') },
      { name: 'E2E bare '.repeat(3) + 'Wide'.repeat(40), slug: 'e2e-bare' },
    ]) {
      const response = await request.post(`${url}/api/products`, {
        headers,
        data: { sells: 'item', ...data },
      })
      expect(response.ok(), await response.text()).toBe(true)
      ids[data.name] = (await response.json()).doc.id
    }
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`${url}/api/products?where[name][like]=E2E`, { headers })
    await cleanupTestUser(keeper)
  })

  const cards = (page: Page) => page.getByRole('main').getByRole('article')

  test('the shop shows its sections, each with its products', async ({ page }) => {
    await page.goto(`${url}/shop`)
    await expect(page).toHaveTitle('Shop')
    expect(products).toHaveLength(11)
    const sections = fs
      .readdirSync('src/seed/content/sections')
      .map((name) => JSON.parse(fs.readFileSync(`src/seed/content/sections/${name}`, 'utf8')))
      .sort((a, b) => a.position - b.position)
    for (const { slug, title } of sections) {
      const section = page.locator('section', {
        has: page.getByRole('heading', { level: 2, name: title, exact: true }),
      })
      const inside = products.filter((p) => p.sections[0].sectionKey === slug)
      expect(inside.length, title).toBeGreaterThan(0)
      await expect(section.getByRole('article').getByRole('heading')).toHaveText(
        inside.map((p) => p.name),
      )
    }
    // Custom cakes are asked about, never paid for here.
    const cakes = cards(page).filter({ hasText: 'Wedding cakes' })
    await expect(cakes).toContainText('From €350')
    await expect(cakes.getByRole('link', { name: 'Find out more: Wedding cakes' })).toHaveAttribute(
      'href',
      '/weddings',
    )
    await expect(cards(page).filter({ hasText: 'Gift Card' })).toContainText('€20 – €200')
  })

  test('each product page returns 200 with its name and price, and fits a phone', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await page.setViewportSize(phoneViewport)
    for (const { slug, name } of products) {
      const response = await page.goto(`${url}/product/${slug}`)
      expect(response!.status(), slug).toBe(200)
      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(name)
      await expect(main.locator('.price').first()).toContainText(/€\d+/)
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, slug).toBe(phoneViewport.width)
    }
  })

  test('category pages list their products', async ({ page }) => {
    await page.goto(`${url}/product-category/downloads`)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Recipes')
    await expect(cards(page).getByRole('heading')).toHaveText([
      'Limited Time Offer! Recipe Bundle',
      'Bake Ahead & Freeze: Lunchbox Treats Recipe Pack',
      'Sugarcoated Summer Bakes Pack',
    ])

    // Sections there were before are still linked to.
    for (const before of ['booking-links', 'products']) {
      await page.goto(`${url}/product-category/${before}/`)
      await expect(page).toHaveURL(`${url}/shop`)
    }
  })

  test('unknown products and categories are not found', async ({ page }) => {
    for (const path of ['product/nothing', 'product-category/nothing', 'product']) {
      const response = await page.goto(`${url}/${path}`)
      expect(response!.status(), path).toBe(404)
      await expect(page.getByRole('main').getByText('Page not found')).toBeVisible()
    }
  })

  test('products made by hand are shown, and strangers cannot see hidden ones', async ({
    page,
    request,
  }) => {
    await page.goto(`${url}/shop`)
    const old = cards(page).filter({ hasText: 'E2E old' })
    await expect(old).toContainText('Typed by hand')
    await expect(old).toContainText('€12.50')
    // There is no time to make it: it can be looked at, not bought.
    const full = cards(page).filter({ hasText: 'E2E too much' })
    await expect(full.locator('span.shop-button')).toHaveText('Fully booked')
    await expect(full.getByRole('link', { name: /^Order/ })).toHaveCount(0)
    await full.scrollIntoViewIfNeeded()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/grey.png` })
    // It has no address of its own, and still a page.
    await old.getByRole('link', { name: 'E2E old', exact: true }).click()
    await expect(page).toHaveURL(`${url}/product/${ids['E2E old']}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E old')

    await expect(cards(page).filter({ hasText: 'E2E hidden' })).toHaveCount(0)
    expect((await page.goto(`${url}/product/e2e-hidden`))!.status()).toBe(404)
    const seen = await request.get(`${url}/api/products?where[slug][equals]=e2e-hidden`, {
      headers: { Cookie: '' },
    })
    expect((await seen.json()).totalDocs).toBe(0)
  })

  test('the price field wins over a price in the text', async ({ page }) => {
    await page.goto(`${url}/product/e2e-priced`)
    const main = page.getByRole('main')
    await expect(main.getByText('€4.00')).toBeVisible()
    await expect(main.getByText('€9.99')).toHaveCount(0)
    await expect(main.getByText('Fresh')).toBeVisible()
  })

  test('a product with only a very long name fits a phone', async ({ page }) => {
    await page.setViewportSize(phoneViewport)
    for (const path of ['product/e2e-bare', 'shop']) {
      const response = await page.goto(`${url}/${path}`)
      expect(response!.status()).toBe(200)
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width, path).toBe(phoneViewport.width)
    }
  })

  test('a picture added twice is shown once', async ({ page, request }) => {
    const media = await (await request.get(`${url}/api/media?limit=2&sort=id`)).json()
    const [first, second] = media.docs.map(({ id }: { id: number }) => id)
    const response = await request.post(`${url}/api/products`, {
      headers,
      data: {
        name: 'E2E twice',
        sells: 'item',
        slug: 'e2e-twice',
        image: first,
        gallery: [{ image: first }, { image: second }, { image: second }],
      },
    })
    expect(response.ok(), await response.text()).toBe(true)
    await page.goto(`${url}/product/e2e-twice`)
    await expect(page.getByRole('button', { name: /^Show picture/ })).toHaveCount(2)
  })

  test('a small picture shows larger when chosen', async ({ page }) => {
    await page.goto(`${url}/product/custom-cake-toppers`, { waitUntil: 'networkidle' })
    const large = page.locator('.product-picture img')
    const before = await large.getAttribute('src')
    await page.getByRole('button', { name: 'Show picture 3' }).click()
    await expect(large).not.toHaveAttribute('src', before!)
  })

  test('recipe pack buttons reach their products', async ({ page, request }) => {
    for (const [path, slug] of [
      ['sugarcoated-recipes', 'limited-time-offer-recipe-bundle'],
      ['sugarcoated-recipes', 'sugarcoated-summer-bakes-pack'],
      ['sugarcoated-recipes', 'bake-ahead-freeze-lunchbox-treats-recipe-pack'],
    ]) {
      await page.goto(`${url}/${path}`)
      const link = page.getByRole('main').locator(`a.button[href="/product/${slug}/"]`)
      await expect(link.first(), `${path} to ${slug}`).toBeVisible()
    }
    // Links in databases filled before this, and from elsewhere.
    const address = `${url}/downloads/back-to-school-recipes`
    // Temporary, so that browsers do not remember it if the address is wanted again.
    const redirect = await request.get(address, { maxRedirects: 0 })
    expect(redirect.status()).toBe(307)
    const old = await request.get(`${address}/`)
    expect(old.url()).toBe(`${url}/product/bake-ahead-freeze-lunchbox-treats-recipe-pack`)
    expect(old.status()).toBe(200)
  })
})

test.describe('Search engines', () => {
  test('the sitemap lists what can be found, and only that', async ({ request, page }) => {
    const map = await (await request.get(url + '/sitemap.xml')).text()
    const listed = [...map.matchAll(/<loc>([^<]+)/g)].map(([, found]) => new URL(found).pathname)
    expect(listed).toEqual([...new Set(listed)])
    for (const path of ['/', '/weddings', '/blog', '/shop', '/product/custom-cake-toppers']) {
      expect(listed).toContain(path)
    }
    // Asked to stay out of search results.
    const hidden = fs
      .readdirSync('src/seed/content/pages')
      .map((name) => JSON.parse(fs.readFileSync(`src/seed/content/pages/${name}`, 'utf8')))
      .filter(({ hideFromSearch }) => hideFromSearch)
    for (const { slug } of hidden) expect(listed).not.toContain(`/${slug}`)
    expect(await (await request.get(url + '/robots.txt')).text()).toContain('/sitemap.xml')

    await page.goto(url + '/product/custom-cake-toppers')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      /\/product\/custom-cake-toppers$/,
    )
    const facts = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent().then(String),
    )
    expect(facts).toMatchObject({ '@type': 'Product', offers: { price: '8.50' } })
  })

  test('addresses of the old site lead to where things are now', async ({ request }) => {
    for (const [old, now] of Object.entries(oldAddresses)) {
      const response = await request.get(url + old)
      expect(response.status(), old).toBe(200)
      expect(new URL(response.url()).pathname, old).toBe(now)
    }
  })
})

test.describe('Links', () => {
  // Linked from the live site but not copied: signing in and what members see, and one product
  // page that is missing on the live site too.
  const notBuilt = ['/login', '/membership-options', '/product/wedding-cake-tasting-boxes']

  test('every internal link on in-scope pages is 200 or on the out-of-scope list', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    const content = ['pages', 'posts', 'products'].flatMap((collection) =>
      fs.readdirSync(`src/seed/content/${collection}`).map((name) => {
        const { slug } = JSON.parse(
          fs.readFileSync(`src/seed/content/${collection}/${name}`, 'utf8'),
        )
        return collection === 'products' ? `/product/${slug}` : `/${slug}`
      }),
    )
    const listings = ['/', '/blog', '/shop']
    const sections = ['/product-category/booking-links', '/product-category/workshops']

    /** Each address linked to, and one page that links to it. */
    const links = new Map<string, string>()
    for (const path of [...listings, ...sections, ...content]) {
      const response = await page.goto(url + path, { waitUntil: 'domcontentloaded' })
      expect(response!.status(), path).toBe(200)
      const found = await page
        .locator('a[href]')
        .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))
      for (const href of found) {
        const { origin, pathname, search } = new URL(href)
        // Other tests add and remove their own documents while this one runs.
        if (origin !== url || /e2e/i.test(pathname)) continue
        links.set(pathname + search, path)
      }
    }

    const broken = new Map<string, string>()
    for (const [link, from] of links) {
      const response = await request.get(url + link)
      if (response.status() === 200) continue
      expect(response.status(), `${link} on ${from}`).toBe(404)
      // Posts of the preview tests, which run at the same time and take them away again.
      if (/^\/preview-(test|long)/.test(link)) continue
      // Or a product of another test, which is no longer on the page that listed it.
      if (!(await (await request.get(url + from)).text()).includes(link.split('?')[0])) continue
      broken.set(link.split('?')[0].replace(/\/$/, ''), from)
    }
    expect([...broken.keys()].sort(), JSON.stringify([...broken])).toEqual(notBuilt)
  })
})
