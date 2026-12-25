import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { addDays, day } from '../lib/orders'
import type { Plan } from '../lib/weeks'

/** Days off get a calendar of their own, and hours of work take the place of a number in stock. */
export async function moveToHours(payload: Payload) {
  const { closed } = await payload.findGlobal({ slug: 'shop-settings', depth: 0 })
  if (closed?.length) {
    const { plan } = await payload.findGlobal({ slug: 'working-hours', depth: 0 })
    const { off = [], weeks = {} } = (plan ?? {}) as Plan
    const days = closed.flatMap(({ from, until }) => {
      const [first, last] = [day(from)!, day(until) ?? day(from)!]
      const all: string[] = []
      for (let date = first; date <= last && all.length < 366; date = addDays(date, 1)) {
        all.push(date)
      }
      return all
    })
    await payload.updateGlobal({
      slug: 'working-hours',
      data: { plan: { off: [...new Set([...off, ...days])].sort(), weeks } },
    })
    await payload.updateGlobal({ slug: 'shop-settings', data: { closed: [] } })
    console.log('Moved your days off to Working hours and days off')
  }

  const { drizzle } = payload.db as any
  // What was sold out must not be for sale again. It shows in grey.
  const { rows } = await drizzle.execute(
    sql`update products set taking = 'stopped' where stock <= 0 and sells = 'item' returning name`,
  )
  for (const { name } of rows) console.log(`"${name}" was sold out, so nobody can order it now`)
  await drizzle.execute(sql`update products set stock = null where stock is not null`)
  await drizzle.execute(sql`delete from product_types_uses where value = 'stock'`)
}
