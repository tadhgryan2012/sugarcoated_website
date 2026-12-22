import type { Field } from 'payload'

/**
 * Which seed file a document came from. It stays when the owner changes the address or the
 * words, so seeding again does not add the document a second time.
 */
export const seedKey: Field = {
  name: 'seedKey',
  type: 'text',
  index: true,
  // A copy is the owner's own document.
  hooks: { beforeDuplicate: [() => null] },
  admin: { hidden: true },
}
