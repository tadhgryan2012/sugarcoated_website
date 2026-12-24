import { Crimson_Pro, Dosis, Poppins, Roboto, Roboto_Slab } from 'next/font/google'

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  style: ['normal', 'italic'],
  variable: '--font-body',
})
const crimson = Crimson_Pro({ subsets: ['latin'], variable: '--font-heading' })
const dosis = Dosis({ subsets: ['latin'], variable: '--font-title' })
const robotoSlab = Roboto_Slab({ subsets: ['latin'], variable: '--font-phone' })
const roboto = Roboto({ subsets: ['latin'], variable: '--font-name' })

/** The site's lettering, as classes for the top of a document. */
export const fonts = [poppins, crimson, dosis, robotoSlab, roboto].map((f) => f.variable).join(' ')
