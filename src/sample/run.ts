import { getPayload } from 'payload'

import config from '../payload.config'
import { addSample, removeSample } from './sample'

// Made-up orders must never end up between real ones.
const { hostname } = new URL(process.env.DATABASE_URL || process.env.DATABASE_URI || 'none://none')
if (!['localhost', '127.0.0.1'].includes(hostname) || process.env.NODE_ENV === 'production') {
  console.error(
    'This only works on the copy of the site on your own computer. Nothing was changed.',
  )
  process.exit(1)
}
const payload = await getPayload({ config })
if (process.env.SAMPLE === 'remove') {
  await removeSample(payload)
  console.log('The made-up customers, orders and products are gone.')
} else {
  await addSample(payload)
  console.log(
    'Added made-up customers, enquiries, orders, a class, gift cards and a discount code.',
  )
  console.log('Gift cards: SAMPLE-GIFT-50 and SAMPLE-GIFT-100. Discount: SAMPLE10.')
}
process.exit(0)
