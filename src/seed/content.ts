// Copied from https://sugarcoatedbylisa.ie. Only used to fill empty globals.

export const header = {
  phone: '087 2765185',
  social: {
    facebook: 'https://www.facebook.com/sugarcoatedbylisa',
    instagram: 'https://www.instagram.com/explore/locations/1004836250/cakes-by-lisa-ryan',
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
    { side: 'left' as const, label: 'MEMBERSHIP', href: '/cakeschool/sugarcoated-cake-school/' },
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

export type SeedImage = { file: string; alt: string }

export const intro = {
  headingTop: 'Made For You',
  headingBottom: 'With Love',
  body: [
    'I create bespoke handcrafted cakes for your special occasions, taking great pride in providing cakes and treats that taste sensational and are visually stunning.',
    'All cakes are baked from scratch the old fashioned way with top quality locally sourced ingredients where possible, real butter, free range eggs, Belgium chocolate, jams and curds.',
    'Each cake is individually designed and meticulously handcrafted to ensure it reflects your personality and style making a stunning feature on your special occasion.',
  ].join('\n'),
  buttonLabel: 'Learn more',
  buttonHref: '/about-me/',
  image: { file: 'homeimage.jpg', alt: 'Cakes by Sugarcoated By Lisa' },
}

export const cards = [
  {
    title: 'Weddings',
    text: 'Let me create the wedding cake of your dreams whether traditional, contemporary, elegant, rustic, romantic or whimsical.',
    href: '/weddings/',
    image: { file: '4-weddingcakes.jpg', alt: 'Weddings' },
  },
  {
    title: 'Celebration cakes',
    text: 'Creating cakes that memories are made of, whether it’s a Christening, birthday, engagement, baby shower or graduation',
    href: '/celebration-cakes/',
    image: { file: '5-celebration-cakes.jpg', alt: 'Celebration cakes' },
  },
  {
    title: 'Birthday Parties | Camps | Classes',
    text: 'Let me organise everything for you, entertainment, food, party gift bags, cake even the invitations!',
    href: '/birthday-parties-camps-classes/',
    image: { file: 'bp-6-817x1024.jpg', alt: 'Birthday Parties | Camps | Classes' },
  },
]

export const testimonials = [
  {
    name: 'Gemma',
    quote:
      'I don’t know where to start with this woman, the creation that appeared before us on our wedding day was just amazing! I didn’t see the cake until we arrived at hotel and I can honestly say it was one of the best surprises of the day! It was a serious talking point everyone wanted pictures.',
  },
  {
    name: 'Michelle',
    quote:
      'Lisa made our wedding cake it was stunning! I honestly don’t know how she makes such stunning creations. She did exactly as we wanted and the models were perfect! The cake itself tasted delicious. She was so lovely to deal with and nothing was a drama, I would definitely use Lisa again.',
  },
  { name: 'Jennifer', quote: 'So talented…….we loved our cake' },
  { name: 'Derek', quote: 'Everyone was blown away by the cake it looked and tasted amazing.' },
  {
    name: 'Sarah',
    quote:
      'I wouldn’t go to anyone else for my cakes, Lisa is a talented lady. Every cake is perfection in design and taste.',
  },
  {
    name: 'Bernie',
    quote: 'Thanks so much Lisa, the cake was fab and unfortunately didn’t last long.',
  },
]
