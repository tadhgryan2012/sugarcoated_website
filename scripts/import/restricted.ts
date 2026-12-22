/**
 * Pages whose content is for paying members, though they are open on the live site. They are not
 * imported: the seed holds a "Membership Required" notice in their place.
 */
const paidPages = ['childrens-corner', 'business-resources', 'cake-decoration-guides']

export const isPaidPage = (path: string) => paidPages.includes(path)

/**
 * Pages of the live site that are not wanted: one is out of date, and the others only repeated a
 * form that is on another page. They are not imported.
 */
const removedPages = [
  'cakeschool/sugarcoated-cake-school',
  'wedding-cake-enquiry',
  'celebration-cake-enquiry',
  'party-enquiry',
]

export const isRemovedPage = (path: string) => removedPages.includes(path)

/**
 * Files that are not copied from any page. The first two are sold on /sugarcoated-recipes/, and the
 * third as part of a bundle in the live shop. The others are from Kid's Corner, which is for members.
 * The buttons are kept without a file, so they do not show until the owner adds one.
 */
const forSale =
  /(sugarcoated-summer-bakes-pack|back-to-school-recipes|animal-kingdom-summer-camp|top-tips-for-baking-with-kids-at-home|garden-party-summer-camp|easy-halloween-meringues|halloween-cookies-and-chocolate-biscuit-cake)[^/]*$/i

export function isRestricted(path: string, address: string) {
  const { pathname } = new URL(address, 'https://sugarcoatedbylisa.ie')
  if (!/\/wp-content\/uploads\//i.test(pathname)) return false
  return isPaidPage(path) || forSale.test(decodeURIComponent(pathname))
}

/**
 * Pictures that look like other people's work. The repository is public, so they are not copied.
 */
const notHers = new RegExp(
  [
    // Saved from Pinterest into the post about wedding cake trends.
    '05755f51335b2db74b1fde50073abfdd',
    '08a656d49793151aec202afa1e2dcec9',
    '7fa14bfaa4b38e04b22198f1a5704e77',
    '968101fc356bc4868a4262d6feb32c11',
    '97c1b8b6521cde0217a55aeacbdb4024',
    'f1e2e20659740ee03166033e9c3c6856',
    // Samples of edible images: film and television characters, a singer, footballers, clip art.
    '2025/03/WhatsApp-Image-2025-02-04-at-21\\.08\\.0\\d',
    '2025/03/WhatsApp-Image-2025-02-05-at-09\\.04\\.5\\d',
    // Photos from unsplash.com.
    '-unsplash\\b',
  ].join('|'),
  'i',
)

export const isThirdParty = (address: string) => notHers.test(address)
