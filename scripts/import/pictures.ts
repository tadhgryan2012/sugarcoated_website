/** Which live picture each stored name stands for. */
export type PictureNames = Record<string, string>

/**
 * The name a live picture is stored under, without its ending. The month is part of it because
 * the live site reuses names. Fails when another picture already has the name.
 */
export function claimName(names: PictureNames, url: string) {
  // 2026/12/IMG_1-683x1024.jpeg is a smaller copy of 2026/12/IMG_1.jpeg.
  const original = new URL(url).pathname
    .replace(/^.*\/uploads\/(elementor\/thumbs\/)?/, '')
    .replace(/(-\d+x\d+|-scaled)(?=\.\w+$)/, '')
  const name = original
    .replace(/\.\w+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')

  const holder = Object.hasOwn(names, name) ? names[name] : undefined
  if (holder && holder !== original) {
    throw new Error(`Two pictures would get the same name "${name}": ${holder} and ${original}`)
  }
  names[name] = original
  return name
}
