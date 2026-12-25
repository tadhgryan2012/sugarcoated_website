/**
 * Brings an older database up to date. What used content that was removed is rebuilt from what
 * there is now, and its tables are dropped. "make" runs it when it is needed, after saving a copy
 * of the database.
 */
import { sql } from '@payloadcms/db-postgres'
import fs from 'fs'
import path from 'path'
import { getPayload } from 'payload'

import { blocks } from '../blocks'
import { rows as rowsField } from '../fields/rows'
import { globals } from '../globals'
import { contentDir, seedForms } from '../seed/documents'
import { seedTypes } from '../lib/productTypes'
import { startingTags } from '../lib/tags'
import { upload } from '../seed/upload'
import { linkForms, missingForm, needsUpgrade, withoutRetired } from './convert'
import { homeRows } from './home'
import { completeOldOrders, publicDeposits, withoutDeposits } from './orders'
import { moveToHours } from './hours'
import { askForPhotos } from './photos'
import { completeGiftCard, completeOldProducts } from './shop'
import { completeTypes } from './types'
import { oldHomePage, oldRowFields, oldTextFields, retired } from './retired'

// Before the config is read, so that the old content can be.
blocks.find((block) => block.slug === 'richText')!.fields.push(...oldTextFields)
rowsField.fields.push(...oldRowFields)
blocks.push(...retired)
globals.push(oldHomePage)
// Old content can lack a form, which must not stop the rest of it from being saved.
const chosen = blocks.find((block) => block.slug === 'form')!.fields
Object.assign(
  chosen.find((field) => 'name' in field && field.name === 'form')!,
  {
    required: false,
  },
)
const config = (await import('../payload.config')).default
const payload = await getPayload({ config })

/** The forms the site's own copy of a page has on it, in order, made if they are not there. */
async function formsMeant(collection: string, slug: string) {
  const file = path.join(contentDir, collection, `${path.basename(slug)}.json`)
  if (!fs.existsSync(file)) return []
  const keys = [...fs.readFileSync(file, 'utf8').matchAll(/"formKey":\s*"([^"]+)"/g)].map(
    (match) => match[1],
  )
  if (keys.length) await seedForms(payload, path.join(contentDir, 'forms'))
  const ids: number[] = []
  for (const key of keys) {
    const where = { seedKey: { equals: key } }
    const [form] = (await payload.find({ collection: 'forms', where, limit: 1, depth: 0 })).docs
    if (form) ids.push(form.id)
  }
  return ids
}

/** The page of events lists them by itself now, instead of leaving that to be typed. */
const listsEvents = process.env.ADD_EVENTS === '1'
const withEvents = (slug: string, rows: any[]) => {
  const [first, ...rest] = rows
  if (!listsEvents || slug !== 'all-events' || !first?.columns?.length) return rows
  if (JSON.stringify(rows).includes('"blockType":"events"')) return rows
  const [column, ...others] = first.columns
  const blocks = [...(column.blocks ?? []), { blockType: 'events', most: 'all' }]
  return [{ ...first, columns: [{ ...column, blocks }, ...others] }, ...rest]
}

const unmatched: string[] = []

for (const collection of ['pages', 'posts'] as const) {
  const where = {}
  const { docs } = await payload.find({ collection, where, limit: 0, depth: 0, draft: true })
  for (const { id } of docs) {
    const newest: any = await payload.findByID({ collection, id, depth: 0, draft: true })
    const live: any = await payload.findByID({ collection, id, depth: 0, draft: false })
    const lacking = missingForm(newest.rows) || missingForm(live.rows)
    const meant = lacking ? await formsMeant(collection, newest.slug) : []
    const rebuilt = (rows: any[]) =>
      withEvents(newest.slug, withoutDeposits(linkForms(withoutRetired(rows ?? []), meant)))
    if (missingForm(rebuilt(newest.rows))) unmatched.push(newest.title)
    const deposit = [newest.rows, live.rows].some(
      (rows) => JSON.stringify(withoutDeposits(rows ?? [])) !== JSON.stringify(rows ?? []),
    )
    const lists = withEvents(newest.slug, live.rows ?? []) !== live.rows && listsEvents
    const stale =
      (lists && newest.slug === 'all-events') ||
      needsUpgrade(newest.rows) ||
      needsUpgrade(live.rows) ||
      meant.length > 0 ||
      deposit
    if (!stale) continue

    const save = (rows: any[], draft: boolean, more: object = {}) =>
      payload.update({ collection, id, draft, data: { ...more, rows } as never })
    // Everything about a version is given back: otherwise what was left out is taken from the
    // newest one, which would publish changes that were never published.
    const fields = ({ rows: _r, id: _i, createdAt: _c, updatedAt: _u, ...rest }: any) => rest

    if (live._status === 'published') {
      await save(rebuilt(live.rows), false, { ...fields(live), _status: 'published' })
      // Changes that were saved but not yet published stay unpublished.
      if (newest._status === 'draft') {
        await save(rebuilt(newest.rows), true, fields(newest))
      }
    } else {
      await save(rebuilt(newest.rows), true)
    }
    console.log(`Rebuilt ${collection.slice(0, -1)}: ${newest.title}`)
  }
}

await seedTypes(payload)
await completeOldOrders(payload)
if (process.env.ADD_TAGS === '1') await startingTags(payload)

// The home page was a form of its own. Its content becomes the page at "home".
const { drizzle } = payload.db as any
const homeTables = await drizzle.execute(
  sql`select tablename as name from pg_tables
      where schemaname = 'public' and tablename ~ '^home_page(_|$)'`,
)
const front = await payload.count({ collection: 'pages', where: { slug: { equals: 'home' } } })
if (homeTables.rows.length && !front.totalDocs) {
  const old: any = await payload.findGlobal({ slug: 'home-page' as never, depth: 0 })
  const rows = homeRows({
    ...old,
    ornament: await upload(payload, { file: 'ornament.png', alt: 'Swirl' }),
    party: await upload(payload, { file: '2020-08-testimonials-2.jpg', alt: 'Testimonials' }),
  })
  await payload.create({
    collection: 'pages',
    data: { title: 'Home', slug: 'home', seedKey: 'home', rows, _status: 'published' } as never,
  })
  console.log('Made your home page into an ordinary page')
}
for (const { name } of homeTables.rows) {
  await drizzle.execute(sql.raw(`drop table if exists "${name}" cascade`))
}

// Their tables, the older versions' too, so that nothing asks about them later.
const gone = '^_?(pages|posts)(_v)?_blocks_(heading|features|testimonials|table|carousel)(_|$)'
const kinds = '^enum__?(pages|posts)(_v)?_blocks_(heading|features|testimonials|table|carousel)_'
const tables = await drizzle.execute(
  sql`select tablename as name from pg_tables where schemaname = 'public' and tablename ~ ${gone}`,
)
for (const { name } of tables.rows) {
  await drizzle.execute(sql.raw(`drop table if exists "${name}" cascade`))
}
const types = await drizzle.execute(
  sql`select typname as name from pg_type where typname ~ ${kinds}`,
)
for (const { name } of types.rows) {
  await drizzle.execute(sql.raw(`drop type if exists "${name}" cascade`))
}

// The settings that were dropped, now that nothing needs them.
const settings = [
  { table: '(_version)?_rows', columns: ['width', 'align', 'reverse_on_phone'] },
  { table: '_blocks_rich_text', columns: ['bullets', 'spaced_list', 'indent', 'small_on_phone'] },
]
for (const { table, columns } of settings) {
  const holding = await drizzle.execute(
    sql`select tablename as name from pg_tables
        where schemaname = 'public' and tablename ~ ${`^_?(pages|posts)(_v)?${table}$`}`,
  )
  for (const { name } of holding.rows) {
    for (const column of columns) {
      await drizzle.execute(sql.raw(`alter table "${name}" drop column if exists "${column}"`))
    }
  }
}
const choices = await drizzle.execute(
  sql`select typname as name from pg_type
      where typname ~ '^enum__?(pages|posts).*(_rows_width|_rows_align|_rich_text_bullets)$'`,
)
for (const { name } of choices.rows) {
  await drizzle.execute(sql.raw(`drop type if exists "${name}" cascade`))
}

// Deposits are paid through an order's own link now, not bought in the shop. Last,
// because "make" runs this again for as long as they are there.
await payload.delete({
  collection: 'products',
  where: { slug: { in: Object.keys(publicDeposits) } },
})

// Those that do not say what they are yet are from before the new shop.
const unsorted = await drizzle.execute(sql`select id from products where sells is null order by id`)
await completeOldProducts(
  payload,
  unsorted.rows.map(({ id }: { id: number }) => id),
)
await completeGiftCard(payload)
await completeTypes(payload)
await askForPhotos(payload)
await moveToHours(payload)

if (unmatched.length) {
  console.log(`Choose the form on these pages, in the editor: ${unmatched.join(', ')}`)
}
console.log('The database is up to date.')
process.exit(0)
