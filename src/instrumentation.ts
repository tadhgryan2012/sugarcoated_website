/** Runs once when the site starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { startHourly } = await import('./lib/hourly')
  startHourly()
}
