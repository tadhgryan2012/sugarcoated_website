/** Trimming pictures, and laying out any number of them. The picture itself is never changed. */

/** What is taken off the top, right, bottom and left, as shares. */
export type Crop = [number, number, number, number]

/** However it is dragged, a tenth of the picture is left each way. */
const most = 90

export function parseCrop(value: string | null | undefined): Crop | null {
  const parts = (value ?? '').split(',').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null
  const [top, right, bottom, left] = parts.map((part) => Math.min(most, Math.max(0, part)))
  const crop = [top, right, Math.min(bottom, most - top), Math.min(left, most - right)].map(
    (part) => part / 100,
  ) as Crop
  return crop.some(Boolean) ? crop : null
}

/** Width over height of what is left after trimming. */
export function shownRatio(width: number, height: number, value?: string | null) {
  const [top, right, bottom, left] = parseCrop(value) ?? [0, 0, 0, 0]
  return (width * (1 - left - right)) / (height * (1 - top - bottom))
}

const percent = (share: number) => `${Math.round(share * 10000) / 100 + 0}%`

/** Where to put the whole picture inside its frame so that only the wanted part shows. */
export function cropBox(width: number, height: number, value?: string | null, frame?: number) {
  const [top, right, bottom, left] = parseCrop(value) ?? [0, 0, 0, 0]
  const ratio = shownRatio(width, height, value)
  // What is left covers the frame, which may be of another shape.
  const wide = frame ? Math.max(1, ratio / frame) : 1
  const tall = frame ? Math.max(1, frame / ratio) : 1
  const across = wide / (1 - left - right)
  const down = tall / (1 - top - bottom)
  return {
    width: percent(across),
    height: percent(down),
    left: percent((1 - wide) / 2 - left * across),
    top: percent((1 - tall) / 2 - top * down),
  }
}

/**
 * Splits pictures, given by their ratios, into rows that each add up to about the target. They
 * are shared out evenly, so no row is crowded and none is left with a stray. Every picture in a
 * row is then the same height and the row is exactly full.
 */
export function pictureRows(ratios: number[], target: number): number[][] {
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0)
  const each = total / Math.max(1, Math.round(total / target))
  const rows: number[][] = []
  let before = 0
  ratios.forEach((ratio, i) => {
    // A picture belongs to the row that its middle falls in.
    const row = Math.floor((before + ratio / 2) / each - 1e-9)
    ;(rows[row] ??= []).push(i)
    before += ratio
  })
  return rows.filter(Boolean)
}
