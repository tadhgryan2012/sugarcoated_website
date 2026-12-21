# Home page design

## Intent
Rebuild sugarcoatedbylisa.ie on this Next.js + Payload app so it looks the same as the
live WordPress site. This first piece is the home page, with its content editable in the admin panel.

## Goals
- Home page matches the live one at desktop (1280px) and phone (390px) widths.
- Words, photos, testimonials, menus and footer are editable in `/admin`.
- Header and footer are shared, so later pages get them automatically.
- A fresh install can load the current content with one command.

## Not in this piece
Other pages, members' area, events, shop changes, a working newsletter signup, and the
live site's analytics and marketing scripts. Anti-goal: WordPress/Elementor markup in our code.

## Approaches
1. **Editable in admin (chosen).** Clean layout, content in Payload. More setup; no code needed for changes.
2. Fixed in code. Quicker; every change needs code.
3. Copy WordPress HTML/CSS. Fast match; tangled and hard to edit or reuse.

## What the page does
- **Header:** pink band, phone link, round icons (Facebook, Instagram, login, cake school),
  centred logo with menu items on both sides, one level of dropdowns, scalloped lower edge.
  It scrolls with the page. On phones: logo, menu button, icons.
- **Intro:** two-tone heading "Made For You / With Love", divider icon, text, "Learn more"
  button, photo collage (one image). Text fades in from the left, image from the right.
- **Cards:** photo, title, text, button. Three across on desktop, stacked on phones.
- **Testimonials:** slider with dots; advances every 9 seconds, loops, pauses on hover.
- **Footer:** two text blocks on pink; then quick links, newsletter box, phone, email,
  address and social icons on plum. Keeps "Developed by JL Designs". Year updates itself.

## Content in the admin panel
Three Payload globals, publicly readable, editable when logged in:
- **Header:** phone, social links, menu items (label, link, optional child items; side: left or right).
- **Footer:** text blocks (heading, text), quick links, email, address.
- **Home page:** intro (two heading lines, text, button label and link, image),
  cards (image, title, text, link), testimonials (quote, name).

Phone and social links are entered once, in Header, and reused by the footer.
Logo, divider and decorative backgrounds are fixed in code.

## Loading current content
`npm run seed` fills the globals and uploads the images, which are committed to the repo so it
does not depend on the live site. It skips any global that already has content.

## Calls made (change any)
- Menu and button links use the live site's paths. Unbuilt pages show "not found".
- The newsletter box looks the same; submitting says signup is not available yet.
- Page title and description are copied from the live site.
- If a section has no content, it is hidden.
- The template welcome page and its styles are removed; shop and other pages get the new header and footer.

## Done when
- Side-by-side screenshots at both widths match in layout, colours, fonts and images.
- Editing a testimonial in `/admin` changes the home page.
- Type check, lint and build pass.
