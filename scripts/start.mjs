/**
 * One command to set up or restart the site on your own computer:
 *
 *   make            (or: node scripts/start.mjs)
 *
 * It creates whatever is missing, starts what is stopped, and runs the site until Ctrl+C.
 * It is safe to run again. "node scripts/start.mjs stop" stops the database, "storage" moves
 * pictures and files to a storage container of their own, and "storage-off" brings them back.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

process.chdir(path.join(import.meta.dirname, '..'))

const container = 'sugar-db'
const image = 'postgres:17'
const files = 'sugar-files'
const filesImage = 'rustfs/rustfs:1.1.0'
// Only for this container, which only this computer can reach.
const filesSettings = {
  S3_BUCKET: 'sugarcoated',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY: 'sugar',
  S3_SECRET_KEY: 'sugar-dev-files',
}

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

const exists = (which = container) => docker('container', 'inspect', which).status === 0

if (process.argv[2] === 'stop') {
  for (const which of [container, files]) {
    if (dockerRuns.status === 0 && exists(which)) docker('stop', which)
  }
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

const setting = (key) =>
  fs.readFileSync('.env', 'utf8').match(new RegExp(`^${key}=["']?([^"'\\r\\n]*)`, 'm'))?.[1]
const setSettings = (settings) => {
  let text = fs.readFileSync('.env', 'utf8')
  for (const [key, value] of Object.entries(settings)) {
    const line = new RegExp(`^${key}=.*$`, 'm')
    if (line.test(text)) text = text.replace(line, `${key}=${value}`)
    else text = `${text.trimEnd()}\n${key}=${value}\n`
  }
  fs.writeFileSync('.env', text)
}

/** The container that stands in for Cloudflare or Amazon on your own computer. */
const startFiles = async () => {
  if (exists(files)) {
    say('Starting the file storage')
    const started = docker('start', files)
    if (started.status !== 0) fail(started.stderr)
  } else {
    say('Creating the file storage (the first time downloads it, which takes a few minutes)')
    const { S3_ACCESS_KEY, S3_SECRET_KEY } = filesSettings
    const created = spawnSync(
      'docker',
      [
        ...['run', '-d', '--name', files, '-v', 'sugar-files-data:/data'],
        ...['-p', '127.0.0.1:9000:9000', '-p', '127.0.0.1:9001:9001'],
        ...['-e', `RUSTFS_ACCESS_KEY=${S3_ACCESS_KEY}`, '-e', `RUSTFS_SECRET_KEY=${S3_SECRET_KEY}`],
        filesImage,
      ],
      { stdio: 'inherit' },
    )
    if (created.status !== 0) {
      docker('rm', files)
      fail('The file storage could not be created. The message above says why.')
    }
  }
  for (let second = 0; second < 60; second++) {
    const answer = await fetch(`${filesSettings.S3_ENDPOINT}/health`).catch(() => null)
    if (answer?.ok) return
    await new Promise((done) => setTimeout(done, 1000))
  }
  fail(`The file storage did not start. See: docker logs ${files}`)
}
const filesHere = () => setting('S3_ENDPOINT') === filesSettings.S3_ENDPOINT

if (process.argv[2] === 'storage') {
  if (setting('S3_BUCKET') && !filesHere()) {
    fail('.env already names another storage server, so nothing was changed.')
  }
  await startFiles()
  npm('install')
  setSettings(filesSettings)
  npm('run copy-files')
  say('Pictures and files are in the storage container now. Start the site again with: make')
  say('To look inside, open http://localhost:9001 (name: sugar, password: sugar-dev-files)')
  process.exit(0)
}
if (process.argv[2] === 'storage-off') {
  if (!filesHere()) fail('Pictures and files are not in the storage container.')
  await startFiles()
  npm('run copy-files -- back')
  setSettings(Object.fromEntries(Object.keys(filesSettings).map((key) => [key, ''])))
  say('Pictures and files are in the folders beside the site again. Start it with: make')
  process.exit(0)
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

if (filesHere()) await startFiles()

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
// Or a page of events from before there was a list that fills itself.
const events = ask(
  "select 1 from pages where slug = 'all-events' and to_regclass('pages_blocks_events') is null",
)
if (events.stdout?.trim() === '1') process.env.ADD_EVENTS = '1'
// Or customers from before they could have tags.
const tags = ask("select 1 from products where to_regclass('tags') is null limit 1")
if (tags.stdout?.trim() === '1') process.env.ADD_TAGS = '1'
// Or products from before there were types to give them.
const untyped = ask(
  'select 1 from products where not exists (select 1 from information_schema.columns ' +
    "where table_name = 'products' and column_name = 'type_id') limit 1",
)
const typeless = ask('select 1 from products where type_id is null limit 1')
// Or a form that could only ask for a link to a picture.
const links = ask(
  "select 1 from forms_fields where label = 'Link to reference image' and type = 'text' limit 1",
)
// Or days off and numbers in stock, from before there were working hours.
const closed = ask('select 1 from shop_settings_closed limit 1')
const stock = ask('select 1 from products where stock is not null limit 1')
const counts = ask("select 1 from product_types_uses where value = 'stock' limit 1")
const checks = [answer, deposits, plain, unsorted, gift, giftBefore, events, tags, links]
const old = [...checks, untyped, typeless, closed, stock, counts].some(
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
