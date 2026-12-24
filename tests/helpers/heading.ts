import { withoutRetired } from '../../src/upgrade/convert'

/** A heading of a page: Text in a heading style. */
export const heading = (text: string, level: '1' | '2' | '3' = '2', more: object = {}) =>
  withoutRetired([{ columns: [{ blocks: [{ blockType: 'heading', text, level, ...more }] }] }])[0]
    .columns[0].blocks[0]
