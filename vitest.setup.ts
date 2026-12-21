// Any setup scripts you might need go here

// Load .env files
import 'dotenv/config'

// Tests delete content and media. Stop here, before any test file is loaded,
// unless the database Payload will connect to is a test database.
const databaseUrl = process.env.DATABASE_URL || process.env.DATABASE_URI
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Refusing to run tests: set DATABASE_URL to a database whose name ends in _test')
}
