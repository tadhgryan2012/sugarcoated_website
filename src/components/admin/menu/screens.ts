import type { CollectionConfig, GlobalConfig } from 'payload'

type Tab = { slug: string; label: string }
type Screen = {
  slug: string
  name: string
  /** For the menu, where there is less room. */
  short?: string
  about: string
  tabs?: Tab[]
  /** Where it shows one type of product, with * for the number of the type. */
  types?: string
}

/**
 * The menu of the admin, and the cards on its first screen. Each one is found by the slug of its
 * collection or global. A screen with tabs stands for them all, so only its first is in the menu.
 */
export const menu: { group: string; screens: Screen[] }[] = [
  {
    group: 'Orders and shop',
    screens: [
      {
        slug: 'orders',
        name: 'Orders',
        about: 'What to make, when it is due and what is paid',
        types: '/admin/collections/orders?type=*',
      },
      { slug: 'form-entries', name: 'Enquiries', about: 'Messages sent through the website' },
      {
        slug: 'customers',
        name: 'Customers',
        about: 'Names, emails and phone numbers, and groups of them',
        tabs: [
          { slug: 'customers', label: 'Customers' },
          { slug: 'tags', label: 'Tags' },
        ],
      },
      {
        slug: 'products',
        name: 'Products',
        about: 'What you sell: cakes, toppers, classes and recipes',
        types: '/admin/collections/products?where[or][0][and][0][type][equals]=*',
        tabs: [
          { slug: 'products', label: 'Products' },
          { slug: 'product-types', label: 'Types of product' },
          { slug: 'shop-sections', label: 'Sections of the shop' },
          { slug: 'private-files', label: 'Private files' },
          { slug: 'shop-settings', label: 'Wording of the shop' },
        ],
      },
      {
        slug: 'gift-cards',
        name: 'Gift cards and discounts',
        about: 'What is left on each card, and codes for money off',
        tabs: [
          { slug: 'gift-cards', label: 'Gift cards' },
          { slug: 'discounts', label: 'Discount codes' },
        ],
      },
    ],
  },
  {
    group: 'Website',
    screens: [
      { slug: 'pages', name: 'Pages', about: 'Change the words and pictures of the website' },
      { slug: 'posts', name: 'Blog posts', about: 'Write and change posts' },
      { slug: 'newsletters', name: 'Newsletters', about: 'Email news to those who signed up' },
      { slug: 'forms', name: 'Forms', about: 'The questions people answer on your pages' },
      {
        slug: 'media',
        name: 'Pictures and files',
        about: 'Everything on the website. Anyone can open these',
      },
      {
        slug: 'header',
        name: 'Menu and footer',
        about: 'The top and bottom of every page',
        tabs: [
          { slug: 'header', label: 'Menu at the top' },
          { slug: 'footer', label: 'Footer at the bottom' },
        ],
      },
    ],
  },
  {
    group: 'Settings',
    screens: [
      {
        slug: 'working-hours',
        name: 'Working hours and days off',
        short: 'Hours and days off',
        about: 'How much you can make in a week, and when you are away',
      },
      { slug: 'users', name: 'Logins', about: 'Who can open this admin, and passwords' },
      { slug: 'card-payments', name: 'Card payments', about: 'Connect your Stripe account' },
      {
        slug: 'customer-emails',
        name: 'Emails',
        about: 'What customers are sent, and where yours arrive',
        types: '/admin/collections/product-types/*#emails',
        tabs: [
          { slug: 'customer-emails', label: 'Emails to customers' },
          { slug: 'sent-emails', label: 'Already sent' },
          { slug: 'form-settings', label: 'Your email account' },
        ],
      },
    ],
  },
]

export const tabsFor = (slug: string) =>
  menu.flatMap(({ screens }) => screens).find(({ tabs }) => tabs?.some((tab) => tab.slug === slug))
    ?.tabs

/** `false` leaves it out of the menu. */
const groupOf = (slug: string) =>
  menu.find(({ screens }) => screens.some((screen) => screen.slug === slug))?.group ?? false

const tabs = (slug: string) => ({
  path: '/components/admin/menu/Tabs#Tabs',
  clientProps: { current: slug },
})

export const collectionInMenu = (collection: CollectionConfig): CollectionConfig => {
  const { slug, admin } = collection
  return {
    ...collection,
    admin: {
      ...admin,
      group: groupOf(slug),
      hideAPIURL: true,
      ...(tabsFor(slug) && {
        components: { ...admin?.components, beforeList: [tabs(slug)] },
      }),
    },
  }
}

export const globalInMenu = (global: GlobalConfig): GlobalConfig => ({
  ...global,
  admin: { ...global.admin, group: groupOf(global.slug), hideAPIURL: true },
  fields: tabsFor(global.slug)
    ? [
        { name: 'tabs', type: 'ui', admin: { components: { Field: tabs(global.slug) } } },
        ...global.fields,
      ]
    : global.fields,
})
