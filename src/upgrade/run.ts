/**
 * Brings a database made before headings became Text, some page settings were dropped, cards, customer comments, tables and carousels were removed, or single pictures became Pictures, up
 * to date: what used them is rebuilt from columns and text, and their tables are dropped.
 * "make" runs it when it is needed, after saving a copy of the database.
 */
import { sql } from '@payloadcms/db-postgres'
import { getPayload } from 'payload'

import { blocks } from '../blocks'
import { rows as rowsField } from '../fields/rows'
import { needsUpgrade, withoutRetired } from './convert'
import { oldRowFields, oldTextFields, retired } from './retired'

// Before the config is read, so that the old content can be.
blocks.find((block) => block.slug === 'richText')!.fields.push(...oldTextFields)
rowsField.fields.push(...oldRowFields)
blocks.push(...retired)
const config = (await import('../payload.config')).default
const payload = await getPayload({ config })

for (const collection of ['pages', 'posts'] as const) {
  const where = {}
  const { docs } = await payload.find({ collection, where, limit: 0, depth: 0, draft: true })
  for (const { id } of docs) {
    const newest: any = await payload.findByID({ collection, id, depth: 0, draft: true })
    const live: any = await payload.findByID({ collection, id, depth: 0, draft: false })
    const stale = needsUpgrade(newest.rows) || needsUpgrade(live.rows)
    if (!stale) continue

    const save = (rows: any[], draft: boolean, more: object = {}) =>
      payload.update({ collection, id, draft, data: { ...more, rows } as never })
    // Everything about a version is given back: otherwise what was left out is taken from the
    // newest one, which would publish changes that were never published.
    const fields = ({ rows: _r, id: _i, createdAt: _c, updatedAt: _u, ...rest }: any) => rest

    if (live._status === 'published') {
      await save(withoutRetired(live.rows ?? []), false, { ...fields(live), _status: 'published' })
      // Changes that were saved but not yet published stay unpublished.
      if (newest._status === 'draft') {
        await save(withoutRetired(newest.rows ?? []), true, fields(newest))
      }
    } else {
      await save(withoutRetired(newest.rows ?? []), true)
    }
    console.log(`Rebuilt ${collection.slice(0, -1)}: ${newest.title}`)
  }
}

// Their tables, the older versions' too, so that nothing asks about them later.
const gone = '^_?(pages|posts)(_v)?_blocks_(heading|features|testimonials|table|carousel)(_|$)'
const kinds = '^enum__?(pages|posts)(_v)?_blocks_(heading|features|testimonials|table|carousel)_'
const { drizzle } = payload.db as any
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

console.log('The database is up to date.')
process.exit(0)
