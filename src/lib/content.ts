import type {
  Access,
  CollectionSlug,
  FieldHook,
  PayloadRequest,
  TextFieldSingleValidation,
} from 'payload'

/** Signed-in staff see everything; everyone else only what is published. */
export const publishedOnly: Access = ({ req }) =>
  req.user ? true : { _status: { equals: 'published' } }

const segment = '[a-z0-9-]+'
const path = new RegExp(`^${segment}(/${segment})*$`)

/** First parts of addresses that the app answers itself. */
const reserved = [
  'admin',
  'api',
  'shop',
  'product',
  'product-category',
  'preview',
  'visual-editor',
  'basket',
  'pay',
]

/** Whether a document in the collection has this address. */
async function uses(req: PayloadRequest, collection: CollectionSlug, slug: string) {
  // The saved copy and the newest draft can have different addresses.
  for (const draft of [false, true]) {
    const { totalDocs } = await req.payload.find({
      collection,
      where: { slug: { equals: slug } },
      draft,
      depth: 0,
      limit: 1,
      req,
    })
    if (totalDocs) return true
  }
  return false
}

/**
 * Gives a duplicated document the first free address: `x-copy`, then `x-copy-2`.
 * Payload's own `x - Copy` is not a valid address.
 */
export const copySlug: FieldHook = async ({ value, req, collection }) => {
  if (!value) return value
  const shared: CollectionSlug[] =
    collection!.slug === 'products' ? ['products'] : ['pages', 'posts']

  for (let n = 1; ; n++) {
    const slug = n === 1 ? `${value}-copy` : `${value}-copy-${n}`
    let taken = false
    for (const other of shared) taken ||= await uses(req, other, slug)
    if (!taken) return slug
  }
}

/** Addresses for pages and posts, which share the top level of the site. */
export const validatePath: TextFieldSingleValidation = async (value, { req, collectionSlug }) => {
  if (!value) return 'Please enter a web address.'
  if (value.startsWith('/') || value.endsWith('/')) {
    return 'Leave out the / at the start and end, e.g. weddings'
  }
  if (!path.test(value)) {
    return 'Use only small letters, numbers and hyphens (-), with / between parts, e.g. blog/my-new-cake'
  }
  // "blog" alone is the list of posts; addresses under it are fine.
  if (value === 'blog' || reserved.includes(value.split('/')[0])) {
    return 'The site already uses this web address. Please choose another.'
  }

  const other = collectionSlug === 'pages' ? 'posts' : 'pages'
  if (await uses(req, other, value)) {
    return `A ${other === 'posts' ? 'post' : 'page'} already uses this web address.`
  }
  return true
}

export const validateProductSlug = (value: string | null | undefined) =>
  !value || new RegExp(`^${segment}$`).test(value)
    ? true
    : 'Use only small letters, numbers and hyphens (-) in the web address, e.g. gift-card'
