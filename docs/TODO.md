# To do

In the order it is meant to be done. Nothing further down is started before what is above it works.

## 1. Get what is there right

- [ ] A real Stripe test key: one order from start to finish
- [ ] The mailbox at HostingIreland as the account the site sends from. Ask how many emails an hour it allows, and set `NEWSLETTER_PER_HOUR` to less. A sending service (Brevo or the like) if that is not enough. Not a mail server of our own
- [x] Events: a list of coming classes that keeps itself up to date
- [x] The newsletter box in the footer signs people up
- [ ] Terms and privacy pages match the new shop. The privacy page also says that the site sees who opens a newsletter. Lisa approves the wording

## 2. Members

- [ ] Accounts for customers, kept apart from the admin's logins. The admin treats anyone who is signed in as staff, so this comes first
- [ ] Subscriptions through Stripe. Who has one gets the Members tag by themselves
- [ ] The members' area: recipes, videos, Kid's Corner and guides. Lisa supplies the files
- [ ] Move the members who already pay through Stripe, without charging them twice. They stay where they are until then

## 3. Go live

- [ ] Files that create the database's tables (`npm run payload migrate:create`), run on each deploy. The seed fills a database; it does not make its tables
- [x] Files can be kept on a storage server. Tried with a container, `make storage`
- [ ] Ask HostingIreland whether the package runs Node.js and Postgres. If not, a VPS
- [ ] A server, a database, and an account for file storage (Cloudflare R2 or Amazon S3)
- [ ] Backups every day, and one that has been restored as a test
- [ ] Old addresses of members' pages lead to the members' area
- [ ] Google Search Console: hand in `/sitemap.xml`, and look for errors in the weeks after
- [ ] Google Business Profile points to the new site

## 4. Running the business (ERP and stock)

Ideas to be added by the owner of this list first.

- [ ] Ingredients, and how much is in stock
- [ ] What each product uses, and so what it costs to make
- [ ] What to buy again, and from whom
- [ ] Suppliers and purchases
- [ ] Expenses, and profit for each order
- [ ] Reports of sales, and an export for the accountant

## Known problems

- A bug in Payload's forms (3.97.0): a choice made in the split second that the server answers an earlier change does not show the fields that go with it, until anything else is changed. Nothing is lost. `Form/index.js` in `@payloadcms/ui` marks the newer change as sent (`MERGE_SERVER_STATE` with `prevStateRef`). Look again after updating Payload.
