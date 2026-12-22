/** A date written as the live site writes it, e.g. October 28, 2025. */
export const longDate = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })
