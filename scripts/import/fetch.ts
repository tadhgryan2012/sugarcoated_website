import { execFile } from 'child_process'
import { setTimeout as wait } from 'timers/promises'
import { promisify } from 'util'

export const site = 'https://sugarcoatedbylisa.ie'

const run = promisify(execFile)

/** The address, if it is on the live site. Pages can name any address, so check each one. */
export function liveAddress(url: string) {
  if (!URL.canParse(url) || new URL(url).origin !== site) {
    throw new Error(`Not an address on ${site}: ${url}`)
  }
  return new URL(url).href
}

/** The site refuses some clients but not curl. Requests are one at a time, with a pause. */
export async function fetchLive(url: string) {
  let next = liveAddress(url)
  for (let hops = 0; hops < 5; hops++) {
    await wait(1000)
    // Redirects are followed here rather than by curl, so that each address is checked.
    const { stdout, stderr } = await run(
      'curl',
      [
        ...['-sSf', '--max-time', '60', '--proto', '=https', '--proto-redir', '=https'],
        ...['-w', '%{stderr}%{redirect_url}', '--', next],
      ],
      { encoding: 'buffer', maxBuffer: 100 * 1024 * 1024 },
    )
    const redirect = stderr.toString().trim()
    if (!redirect) return stdout
    next = liveAddress(redirect)
  }
  throw new Error(`Too many redirects: ${url}`)
}

const cached = new Map<string, Promise<Buffer>>()

export function fetchOnce(url: string) {
  if (!cached.has(url)) cached.set(url, fetchLive(url))
  return cached.get(url)!
}
