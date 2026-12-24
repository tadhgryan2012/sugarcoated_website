import { execSync } from 'child_process'
import 'dotenv/config'
import { getPayload } from 'payload'

/** The e2e tests delete users and content, so they only run against a `_test` database. */
export default async function globalSetup() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
    throw new Error(
      'Refusing to run e2e tests: set DATABASE_URL to a database whose name ends in _test',
    )
  }

  // The integration tests leave test values behind, and the seed only fills empty globals.
  const { default: config } = await import('../../src/payload.config.js')
  const payload = await getPayload({ config })
  // Group fields have to be nulled one by one: an empty object leaves them as they were.
  await payload.updateGlobal({
    slug: 'header',
    data: {
      phone: null,
      social: { facebook: null, instagram: null, login: null, school: null },
      menu: [],
    },
  })
  await payload.updateGlobal({
    slug: 'footer',
    data: { blocks: [], quickLinks: [], email: null, address: null },
  })
  // Left-over documents would take addresses the tests and the seed use.
  for (const collection of [
    ...(['sent-emails', 'checkouts', 'payments', 'orders', 'customers', 'form-entries'] as const),
    ...(['pages', 'posts', 'products', 'shop-sections', 'private-files'] as const),
  ]) {
    await payload.delete({
      collection,
      where: { id: { exists: true } },
      context: { removingEverything: true },
    })
  }

  execSync('npm run seed', { stdio: 'inherit' })
}
