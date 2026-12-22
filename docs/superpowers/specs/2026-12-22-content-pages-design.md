# Content pages design

## Intent
Bring the public content of sugarcoatedbylisa.ie into this app, stored in the database,
looking like the live site. Admin screens are refined later, once the owner gives requirements.

## In scope
- About 27 information pages (weddings, celebration cakes, parties, classes and workshops,
  about, contact, enquiry pages, FAQ, testimonials, terms, privacy and similar).
- 12 blog and cake school posts, and the blog listing.
- Shop listing and 11 product pages, display only.
- Same addresses as the live site, so existing links keep working.

## Not in scope
Login and members' content, cart and checkout, event booking and its management pages,
sending enquiry forms, newsletter signup, analytics, admin screen polish.

## Approaches
1. **Database (chosen).** Loaded by `npm run seed`; content survives later admin changes.
2. Fixed in code. Quicker now; redone to become editable.
3. Pasted WordPress HTML. Fast; messy and hard to edit.

## Storage
Layout and style are stored with the content. The owner is not technical, so every choice is
from a safe preset: no free-form sizes or colour codes.

- **Pages:** title, full path (may contain `/`), description, rows.
  Row: background, spacing, one to four columns. Column: width, blocks.
  Blocks: heading, rich text, image, gallery, button, feature boxes, questions and answers,
  testimonials, form. Text blocks have size, font, colour and alignment presets taken from
  the site's own design. Columns stack on phones automatically.
- **Posts** (new): title, path, date, category, image, excerpt, body (rich text).
- **Products** (existing): add path, categories, gallery and long description; price becomes
  optional for deposits and gift cards. Seeded products have no price, so no Buy button shows.

Pages and posts are looked up by path; products live under `/product/...`. No match shows
"not found". Each request reads the database, so saved edits show on the next load.

A drag-and-drop editor is decided later, after talking to the owner. It would edit this same data.

## Calls made (change any)
- Forms show the live site's fields; submitting says it is not available yet and stores nothing.
- The events page shows its text, without the live event list.
- Content and images are copied once from the live site and committed, so seeding works without it.
- Seeding never overwrites a page, post or product that already exists.
- Existing text blocks change shape. A local database with hand-made pages could lose their body text.

## Done when
- Every in-scope address loads and matches the live page at 1280px and 390px in layout and wording.
- Menu links to in-scope pages no longer show "not found".
- Type check, lint, tests and build pass.
