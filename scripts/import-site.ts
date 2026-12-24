/**
 * Copies pages, posts and products of the live site into src/seed.
 *
 *   npm run import -- weddings blog/some-post product/some-product
 *
 * Writes one JSON file per address, and its pictures at the size they are shown. Run once per
 * address: running it again replaces the file. It stops at anything it cannot store.
 */
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'

import { isPaidPage, isRemovedPage } from './import/restricted'

import { contentDir } from '../src/seed/documents'
import { imageDir } from '../src/seed/upload'
import { withoutRetired } from '../src/upgrade/convert'
import { convertDocument, type ImageRequest } from './import/convert'
import { shareForms } from './import/forms'
import { fetchLive, fetchOnce, site } from './import/fetch'
import { claimName, type PictureNames } from './import/pictures'
import { parseStyles } from './import/styles'

/** Made while importing, written once everything has been understood. */
const pictures = new Map<string, Buffer>()

/** Kept between runs, so a later page cannot take over the name of another picture. */
const namesFile = path.resolve('scripts/import/pictures.json')
let names: PictureNames = {}

const widthOf = async (file: Buffer | string) => (await sharp(file).metadata()).width

async function image({ sources, alt, width }: ImageRequest) {
  const source = sources.find((s) => s.width >= width) ?? sources.at(-1)
  if (!source) throw new Error(`No address for the picture "${alt}"`)

  const name = claimName(names, source.url)

  // The same picture may already be here, large enough. A smaller one stays as it is: databases
  // that were seeded with it would never get a new one of the same name.
  const larger = `${name}-${width}`
  let taken = false
  for (const stored of [name, larger]) {
    for (const file of [`${stored}.jpg`, `${stored}.png`]) {
      const at = path.join(imageDir, file)
      const existing = pictures.get(file) ?? (fs.existsSync(at) ? at : undefined)
      if (!existing) continue
      if ((await widthOf(existing)) >= Math.min(width, source.width)) return { file, alt }
      taken = true
    }
  }

  const original = sharp(await fetchOnce(source.url))
  const clear = !(await original.stats()).isOpaque
  const resized = original.rotate().resize({ width, withoutEnlargement: true })
  const file = `${taken ? larger : name}.${clear ? 'png' : 'jpg'}`
  pictures.set(
    file,
    await (
      clear ? resized.png({ palette: true }) : resized.jpeg({ quality: 78, mozjpeg: true })
    ).toBuffer(),
  )
  return { file, alt }
}

/** Icons are kept twice as large as they are shown, so they stay sharp. */
async function icon(name: string, svg: string) {
  const file = `icon-${name}.png`
  const drawing = sharp(Buffer.from(svg), { density: 300 })
  pictures.set(file, await drawing.resize({ height: 100 }).png({ palette: true }).toBuffer())
  return { file, alt: name.replaceAll('-', ' ') }
}

/** A PDF, next to the pictures. One that is already here is kept: it may have been made smaller. */
async function file(url: string, alt: string) {
  const stored = `${claimName(names, url)}.pdf`
  if (!pictures.has(stored) && !fs.existsSync(path.join(imageDir, stored))) {
    const content = await fetchOnce(url)
    if (!content.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error(`Not a PDF: ${url}`)
    pictures.set(stored, content)
  }
  return { file: stored, alt }
}

const paths = process.argv.slice(2).map((arg) => arg.replace(/^\/+|\/+$/g, ''))
if (!paths.length) throw new Error('Give at least one address, e.g. npm run import -- weddings')

let failed = false
for (const address of paths) {
  console.log(address)
  pictures.clear()
  names = fs.existsSync(namesFile) ? JSON.parse(fs.readFileSync(namesFile, 'utf8')) : {}
  try {
    if (isPaidPage(address)) throw new Error('This page is for paying members, so it is not copied')
    if (isRemovedPage(address)) throw new Error('This page is not wanted, so it is not copied')
    const html = (await fetchLive(`${site}/${address}/`)).toString()
    let css = ''
    for (const [, url] of html.matchAll(
      /href=["']([^"']+\/elementor\/css\/post-\d+\.css[^"']*)/g,
    )) {
      css += await fetchOnce(url.replaceAll('&#038;', '&'))
    }
    const list = { blog: 'blog', product: 'shop' }[address.split('/')[0]]
    const { collection, data } = await convertDocument({
      path: address,
      html,
      styles: parseStyles(css),
      ...(list && { listing: (await fetchOnce(`${site}/${list}/`)).toString() }),
      image,
      icon,
      file,
    })

    const folder = path.join(contentDir, collection)
    fs.mkdirSync(folder, { recursive: true })
    const target = path.join(folder, `${data.slug.replaceAll('/', '--')}.json`)
    const forms = path.join(contentDir, 'forms')
    fs.mkdirSync(forms, { recursive: true })
    const existing = Object.fromEntries(
      fs
        .readdirSync(forms)
        .map((name) => [
          path.parse(name).name,
          JSON.parse(fs.readFileSync(path.join(forms, name), 'utf8')),
        ]),
    )
    const previous = fs.existsSync(target)
      ? [...fs.readFileSync(target, 'utf8').matchAll(/"formKey": "([^"]+)"/g)].map((m) => m[1])
      : []
    const shared = shareForms(data, data.slug, existing, previous)
    for (const [key, form] of Object.entries(shared.added)) {
      fs.writeFileSync(path.join(forms, `${key}.json`), `${JSON.stringify(form, null, 2)}\n`)
    }
    const sorted = Object.fromEntries(Object.entries(names).sort(([a], [b]) => (a < b ? -1 : 1)))
    fs.writeFileSync(namesFile, `${JSON.stringify(sorted, null, 2)}\n`)
    for (const [file, content] of pictures) fs.writeFileSync(path.join(imageDir, file), content)
    // The live site's cards, comments and tables are saved as columns and text.
    const saved: any = shared.data
    if (saved.rows) saved.rows = withoutRetired(saved.rows)
    fs.writeFileSync(target, `${JSON.stringify(saved, null, 2)}\n`)
    const size = [...pictures.values()].reduce((sum, { length }) => sum + length, 0)
    console.log(
      `  saved to ${collection}, ${pictures.size} new files, ${Math.round(size / 1024)} KB`,
    )
  } catch (error) {
    // Nothing of this address is written. The others are still tried.
    failed = true
    console.error(`  FAILED: ${error instanceof Error ? error.message : error}`)
  }
}
process.exit(failed ? 1 : 0)
