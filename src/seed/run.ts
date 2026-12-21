import { getPayload } from 'payload'

import config from '../payload.config'
import { seed } from './seed'

const payload = await getPayload({ config })
console.log('Seeded (false means it already had content):', await seed(payload))
process.exit(0)
