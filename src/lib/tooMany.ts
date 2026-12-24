const recent = new Map<string, number[]>()

/** Whether this visitor has done something too often in the last ten minutes. */
export function tooMany(req: Request, what: string, limit: number) {
  const who = `${what} ${req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'here'}`
  const since = Date.now() - 10 * 60_000
  const times = (recent.get(who) ?? []).filter((time) => time > since)
  if (recent.size > 5000) recent.clear()
  recent.set(who, [...times, Date.now()])
  return times.length >= limit
}
