import { describe, expect, it } from 'vitest'

import { cropBox, parseCrop, pictureRows, shownRatio } from '../../src/lib/crop'

describe('Trimming a picture', () => {
  it('reads what was chosen, and leaves a whole picture alone', () => {
    expect(parseCrop('10,0,20,5')).toEqual([0.1, 0, 0.2, 0.05])
    for (const none of [undefined, null, '', '0,0,0,0', 'x']) expect(parseCrop(none)).toBeNull()
    // Never so much that nothing is left.
    expect(parseCrop('99,0,99,0')).toEqual([0.9, 0, 0, 0])
    expect(parseCrop('60,0,60,0')).toEqual([0.6, 0, 0.3, 0])
  })

  it('shows only what is left of the picture', () => {
    // A square picture with a fifth off the top is wider than it is tall.
    expect(shownRatio(100, 100, '20,0,0,0')).toBeCloseTo(1.25)
    expect(cropBox(100, 100, '20,0,0,0')).toEqual({
      width: '100%',
      height: '125%',
      left: '0%',
      top: '-25%',
    })
  })

  it('fills a box of another shape from the middle of what is left', () => {
    expect(cropBox(200, 100, '0,0,0,0', 1)).toEqual({
      width: '200%',
      height: '100%',
      left: '-50%',
      top: '0%',
    })
  })
})

describe('Rows of pictures', () => {
  const sizes = (count: number, target = 4) =>
    pictureRows(Array(count).fill(1), target).map((row) => row.length)

  it('takes any number, and leaves no picture stranded on a last row', () => {
    expect(sizes(1)).toEqual([1])
    expect(sizes(2)).toEqual([2])
    expect(sizes(4)).toEqual([4])
    expect(sizes(5)).toEqual([5])
    expect(sizes(7)).toEqual([4, 3])
    expect(sizes(9)).toEqual([5, 4])
    expect(Math.max(...sizes(37))).toBeLessThanOrEqual(5)
    expect(sizes(37).reduce((a, b) => a + b)).toBe(37)
    expect(Math.min(...sizes(37))).toBeGreaterThanOrEqual(3)
  })
})
