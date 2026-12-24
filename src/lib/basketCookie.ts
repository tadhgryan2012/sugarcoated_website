import { cookies } from 'next/headers'

import { isToken, newBasket } from './basket'
import { siteAddress } from './stripe'

const name = 'basket'
const keep = {
  path: '/',
  maxAge: 14 * 86_400,
  sameSite: 'lax',
  secure: siteAddress().startsWith('https://'),
} as const

export async function basketOf() {
  const token = (await cookies()).get(name)?.value
  return isToken(token) ? token : ''
}

/** The basket of this visitor, or a new one. */
export async function openBasket() {
  const token = (await basketOf()) || newBasket()
  const jar = await cookies()
  jar.set(name, token, { ...keep, httpOnly: true })
  // Tells the page that it is worth asking how much is in it.
  jar.set('has-basket', '1', keep)
  return token
}
