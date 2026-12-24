import { getPayload } from 'payload'

import config from '@/payload.config'

import { sweepCheckouts } from './checkout'
import { sendReminders } from './customerEmails'
import { sendNewsletters } from './newsletters'

/** What the site does by itself, for as long as it is running. */
async function work() {
  const payload = await getPayload({ config })
  for (const job of [sweepCheckouts, sendReminders, sendNewsletters]) {
    await job(payload).catch((error) =>
      payload.logger.error({ err: error }, 'Something the site does every hour did not work'),
    )
  }
}

export function startHourly() {
  const run = () => void work().catch((error) => console.error(error))
  // A little later, so that the first visitor does not wait for it.
  setTimeout(run, 60_000).unref()
  setInterval(run, 60 * 60_000).unref()
}
