import { APIError, type GlobalConfig } from 'payload'

import { signedIn } from '../access'
import { day } from '../lib/orders'
import { workFor } from '../lib/work'

const date = /^\d{4}-\d{2}-\d{2}$/

export const WorkingHours: GlobalConfig = {
  slug: 'working-hours',
  label: 'Working hours and days off',
  access: { read: signedIn, update: signedIn },
  endpoints: [
    {
      // What is booked in each week, for the calendar here and beside the hours of an order.
      path: '/weeks',
      method: 'get',
      handler: async (req) => {
        if (!req.user) throw new APIError('Please sign in again.', 401)
        const { from, except } = req.query as Record<string, string | undefined>
        const work = await workFor(req.payload, {
          from: date.test(from ?? '') ? from : undefined,
          except: Number(except) || undefined,
        })
        const { docs } = await req.payload.find({
          collection: 'orders',
          where: { dueDate: { exists: true }, progress: { not_in: ['cancelled', 'finished'] } },
          select: { dueDate: true },
          depth: 0,
          pagination: false,
        })
        const due: Record<string, number> = {}
        for (const { dueDate } of docs) due[day(dueDate)!] = (due[day(dueDate)!] ?? 0) + 1
        return Response.json({ ...work, due })
      },
    },
  ],
  fields: [
    {
      name: 'hours',
      type: 'number',
      min: 0,
      max: 168,
      label: 'Hours you can make things in a normal week',
      defaultValue: () => 48,
      admin: {
        description:
          'A week is Monday to Sunday. The shop stops taking orders for a week once its hours are gone. Left empty, there is no limit.',
      },
    },
    {
      name: 'plan',
      type: 'json',
      label: 'Days off, and other weeks',
      validate: (value: unknown) => {
        const { off = [], weeks = {} } = (value ?? {}) as { off?: unknown; weeks?: object }
        const good =
          Array.isArray(off) &&
          off.every((each) => date.test(String(each))) &&
          Object.entries(weeks).every(
            ([monday, hours]) =>
              date.test(monday) && typeof hours === 'number' && hours >= 0 && hours <= 168,
          )
        return good || 'A week has between 0 and 168 hours'
      },
      admin: {
        components: { Field: '/components/admin/orders/WorkCalendar#WorkCalendar' },
      },
    },
  ],
}
