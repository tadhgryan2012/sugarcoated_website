// Copied from https://sugarcoatedbylisa.ie. Only used to fill empty globals.

export const header = {
  phone: '087 2765185',
  social: {
    facebook: 'https://www.facebook.com/sugarcoatedbylisa',
    instagram: 'https://www.instagram.com/sugarcoated_by_lisa/',
    login: '/login/',
    school: '/cakeschool/welcome-to-sugarcoated-cake-school/',
  },
  menu: [
    { side: 'left' as const, label: 'HOME', href: '/' },
    {
      side: 'left' as const,
      label: 'SERVICES',
      href: '#',
      children: [
        { label: 'Birthday Parties', href: '/birthday-parties-camps-classes/' },
        { label: 'Upcoming Workshops', href: '/all-events/' },
        { label: 'Private Workshops', href: '/adults-classes/' },
        { label: 'Corporate Workshops', href: '/corporate-enquiry/' },
        { label: 'School Workshops', href: '/school-sugarcraft-workshops/' },
      ],
    },
    {
      side: 'left' as const,
      label: 'MEMBERSHIP',
      href: '/cakeschool/welcome-to-sugarcoated-cake-school/',
    },
    {
      side: 'right' as const,
      label: 'CAKES',
      href: '#',
      children: [
        { label: 'Wedding Cakes', href: '/weddings/' },
        { label: 'Celebration Cakes', href: '/celebration-cakes/' },
        { label: 'Bookings', href: '/product-category/booking-links/' },
      ],
    },
    {
      side: 'right' as const,
      label: 'SHOP',
      href: '/shop/',
      children: [{ label: 'Downloads', href: '/sugarcoated-recipes/' }],
    },
    { side: 'right' as const, label: 'ABOUT ME', href: '/about-me/' },
    { side: 'right' as const, label: 'BLOG', href: '/blog/' },
    { side: 'right' as const, label: 'CONTACT', href: '/contact/' },
  ],
}

export const footer = {
  blocks: [
    {
      heading: 'About Sugarcoated By Lisa',
      body: 'I create bespoke handcrafted cakes for your special occasions, taking great pride in providing cakes and treats that taste sensational and are visually stunning.',
    },
    {
      heading: 'Peace of Mind',
      body: 'Rest assured at Sugarcoated by Lisa the secret ingredient is always love, the only way to do great work is to love what you do! And when I make my clients smile that’s real success.',
    },
  ],
  quickLinks: [
    { label: 'FAQ', href: '/faq/' },
    { label: 'Terms & Conditions', href: '/terms-and-conditions/' },
    { label: 'Privacy Policy', href: '/privacy-policy-2/' },
    { label: 'Testimonials', href: '/testimonials/' },
  ],
  email: 'info@sugarcoatedbylisa.ie',
  address: 'Barrack Street, Ardfinnan, Clonmel, Co. Tipperary, E91PT97',
}
