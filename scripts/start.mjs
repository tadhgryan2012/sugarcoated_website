/**
 * One command to set up or restart the site on your own computer:
 *
 *   make            (or: node scripts/start.mjs)
 *
 * It creates whatever is missing, starts what is stopped, and runs the site until Ctrl+C.
 * It is safe to run again. "node scripts/start.mjs stop" stops the database.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

process.chdir(path.join(import.meta.dirname, '..'))

const container = 'sugar-db'
const image = 'postgres:17'

const say = (message) => console.log(`\n==> ${message}`)
const fail = (message) => {
  console.error(`\n${message}`)
  process.exit(1)
}

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8' })

/** Through a shell, because on Windows npm is a script (npm.cmd). */
const npm = (command) => {
  if (spawnSync(`npm ${command}`, { shell: true, stdio: 'inherit' }).status !== 0) {
    fail(`"npm ${command}" did not finish. The message above says why.`)
  }
}

const dockerRuns = docker('info')
if (dockerRuns.error) fail('Docker is not installed. Get Docker Desktop, then run this again.')

const exists = () => docker('container', 'inspect', container).status === 0

if (process.argv[2] === 'stop') {
  if (dockerRuns.status === 0 && exists()) docker('stop', container)
  say('The database is stopped. Your pages are kept.')
  process.exit(0)
}

if (dockerRuns.status !== 0) {
  fail(
    'Docker is not running. Open Docker Desktop, wait until it says it is running, then try again.',
  )
}

if (!fs.existsSync('.env')) {
  say('Creating .env (your local settings)')
  const example = fs.readFileSync('.env.example', 'utf8')
  const secret = randomBytes(32).toString('hex')
  fs.writeFileSync('.env', example.replace(/^PAYLOAD_SECRET=.*$/m, `PAYLOAD_SECRET=${secret}`))
}

const address = fs.readFileSync('.env', 'utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)?.[1]
if (!address) fail('.env has no DATABASE_URL. Copy that line from .env.example.')
const database = new URL(address)
const name = database.pathname.slice(1) || 'postgres'
const user = database.username || 'postgres'
if (!['localhost', '127.0.0.1'].includes(database.hostname)) {
  fail('DATABASE_URL in .env points to another computer. This command only runs a local database.')
}

if (exists()) {
  say('Starting the database')
  const started = docker('start', container)
  if (started.status !== 0) fail(started.stderr)
} else {
  say('Creating the database (the first time downloads it, which takes a few minutes)')
  // The newest version 17, but a copy that is already here will do if it cannot be fetched.
  spawnSync('docker', ['pull', image], { stdio: 'inherit' })
  const created = spawnSync(
    'docker',
    [
      ...['run', '-d', '--name', container],
      ...['-e', `POSTGRES_PASSWORD=${decodeURIComponent(database.password) || 'dev'}`],
      ...['-e', `POSTGRES_USER=${user}`, '-e', `POSTGRES_DB=${name}`],
      ...['-p', `${database.port || 5432}:5432`, '-v', 'sugar-db-data:/var/lib/postgresql/data'],
      image,
    ],
    { stdio: 'inherit' },
  )
  if (created.status !== 0) {
    docker('rm', container) // a half-made one would be "started" next time
    fail('The database could not be created. The message above says why.')
  }
}

// -h makes it wait for the real server, not the one that runs while a new database is set up.
let ready = false
for (let second = 0; second < 60 && !ready; second++) {
  ready = docker('exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', user).status === 0
  if (!ready) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)
}
if (!ready) fail(`The database did not start. See: docker logs ${container}`)

say('Installing and updating packages')
npm('install')

const ask = (sql) =>
  docker('exec', container, 'psql', '-h', '127.0.0.1', '-U', user, '-d', name, '-tAc', sql)
// A database made before some kinds of content were removed is brought up to date, after a
// copy of it is saved.
// An older one still has a setting that was dropped, or the home page as a form of its own.
const answer = ask(
  "select 1 from information_schema.columns where (table_name = 'pages_rows' " +
    "and column_name = 'reverse_on_phone') or table_name = 'home_page' limit 1",
)
// Or the deposits that anyone could open in the shop.
const deposits = ask(
  "select 1 from products where slug in ('celebration-cake-deposit-link', 'party-deposit-link', " +
    "'wedding-cake-deposit-link', '1-1-private-class-2') limit 1",
)
// Or products from before the shop had sections and kinds of its own.
const plain = ask(
  'select 1 from products where not exists (select 1 from information_schema.columns ' +
    "where table_name = 'products' and column_name = 'sells') limit 1",
)
const unsorted = ask('select 1 from products where sells is null limit 1')
// Or a gift card from before it could be bought.
const gift = ask(
  "select 1 from products p where seed_key = 'digital-gift-card' and sells = 'ask' and not exists " +
    "(select 1 from products_numbers where parent_id = p.id and path = 'amounts') limit 1",
)
const giftBefore = ask(
  "select 1 from products where seed_key = 'digital-gift-card' and sells = 'ask' and " +
    "to_regclass('products_numbers') is null limit 1",
)
const old = [answer, deposits, plain, unsorted, gift, giftBefore].some(
  ({ status, stdout }) => status === 0 && stdout.trim() === '1',
)
if (old) {
  fs.mkdirSync('backups', { recursive: true })
  const copy = path.join('backups', `before-upgrade-${Date.now()}.sql`)
  say(`Saving a copy of your database to ${copy}`)
  const file = fs.openSync(copy, 'w')
  const dumped = spawnSync('docker', ['exec', container, 'pg_dump', '-U', user, name], {
    stdio: ['ignore', file, 'inherit'],
  })
  fs.closeSync(file)
  if (dumped.status !== 0) fail('The copy could not be saved, so nothing was changed.')
  say('Bringing your content up to date')
  npm('run upgrade-content')
}

/**
 * Content is loaded only into a database that has none, so that pages you delete stay deleted.
 */
const empty = ['pages', 'posts', 'products'].some((table) => {
  const found = ask(`select exists (select 1 from ${table})`)
  return found.status !== 0 || found.stdout.trim() !== 't'
})

if (empty) {
  say('Loading the site content. If it asks questions, see "Update a copy" in README.md')
  npm('run seed')
}

say('Starting the site. Open the address shown below. Press Ctrl+C to stop it.')
const site = spawn('npm run dev', { shell: true, stdio: 'inherit' })
process.on('SIGINT', () => {}) // Ctrl+C reaches the site too; wait for it to close.
site.on('exit', (code) => process.exit(code ?? 0))
