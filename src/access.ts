import type { Access } from 'payload'

/** For what holds people's details or money: only someone signed in to the admin. */
export const signedIn: Access = ({ req }) => Boolean(req.user)

export const staffOnlyAccess = {
  create: signedIn,
  read: signedIn,
  update: signedIn,
  delete: signedIn,
}
