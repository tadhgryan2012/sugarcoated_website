import { getPayload } from 'payload'

import config from '../payload.config'
import { seed } from './seed'

const payload = await getPayload({ config })
console.log('Seeded (false or 0 means the content was already there):', await seed(payload))
process.exit(0)
