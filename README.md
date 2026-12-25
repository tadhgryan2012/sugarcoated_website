# Sugarcoated website

Next.js + Payload CMS + PostgreSQL + Stripe.

## Run it

You need Node.js `^22.23.5`, `^24.22.3` or `>=26.13.1` (`engines` in `package.json`) and Docker. Open Docker Desktop first.

    make

That one command does everything, the first time and every time after: it creates `.env` if you have none, creates or starts the database, installs packages, loads the content into an empty database and runs the site. Then open http://localhost:3000, or http://localhost:3000/admin to create a login and edit it.

- `Ctrl+C` stops the site. `make stop` also stops the database. Your pages are kept.
- `make seed` adds content that is missing, including anything you deleted.
- Windows does not come with `make`. Install it once with `winget install ezwinports.make` and open a new window, or type `node scripts/start.mjs` instead of `make` (`node scripts/start.mjs stop` to stop).
- `git pull` first if you want the newest version of the site.

To see the shop and orders in use, run `make sample` while the site is running (in a second window). It adds made-up customers, enquiries, orders, a class with bookings, events of each kind, gift cards and a discount code. `make sample-off` takes them away again, and nothing else. Both refuse to touch a database that is not on your own computer.

To take payments, see [Card payments](#card-payments).

## If you loaded the site before Forms were added

Forms moved to their own place, which an older database cannot be changed into cleanly. If you have not made edits you want to keep, start again. **This deletes your database, including your login**:

    docker rm -f -v sugar-db
    docker volume rm sugar-db-data
    make

The second command may say there is no such volume, which is fine.

## Edit with a live preview

Open a post or product in the admin and press the eye button at the top right. The page appears beside the form. For posts it updates as you type, and visitors see nothing until you press **Publish changes**. On posts, clicking something in the preview opens it in the form, and clicking in the form shows it in the preview. Products, header and footer have no drafts: their preview updates when you press **Save**, which also makes the change live.

## Visual editor (being tried out)

On this branch, **Pages** in the admin is a tree that follows the site menu, with a box to find one. Clicking a page opens the page itself, header and footer and all.

- Click words to type on them. **Text style** (title, heading, ordinary text and so on) and colour are chosen at the side, from the site's own. The title and heading styles are real headings, which search engines look for.
- Click a box and a black bar appears above it. **+ Left** and **+ Right** add a column beside it, **+ Above** and **+ Below** add a row. It can also copy or delete the box, or remove a column (the others widen to fill the row). Undo brings it back.
- Click an empty box, or **+ Add**, to choose what goes in it: text, pictures, a button, questions and answers or a form. A button can open a file instead of a page. A picture can be round or link somewhere, and one on its own can be given a size. For a card or a customer's comment, give a column a box and put text in it.
- **Pictures** takes any number: upload several at once, or choose ones already on the site. They fill full rows without being cut off, and one on its own is centred. With more than one you can choose the space between them. **Arrangement** chooses fitted rows or large pictures in columns, as on the wedding page. **Picture shape** can make them round. **Crop** lets you drag the sides in; the picture itself stays whole.

A **Carousel** is added like anything else. Click an empty slide, or **+ Add** under one, to put text, pictures or buttons in it; **+ Slide** and **✕ Slide** on the black bar add and remove them. At the side you choose how many show at once, where the arrows go, whether it moves by itself and its size. A slide can have a pink or white box around it, to look like a card.

To make words clickable, select them and press **Link**.

- **Save draft** keeps changes private. **Publish** makes them live.
- **Page settings** holds the title, web address and search engine choices.

Posts and products are still edited in forms. The editor is [Puck](https://puckeditor.com); its own lettering is loaded from puck.run, which visitors never load.

- A coloured row can have a zigzag or cloud **Border style**, and a background picture can be shown whole. Any row, column or item can be set to **Hide on phones**. Words are a size down on phones all over the site.

## Feature cards, customer comments, tables and carousels are gone

Headings are now Text in a heading style, and some settings were dropped (row width, lining columns up, last column first, arrow lists and text margins). `make` upgrades your database for this in the same way.

Start the site with `make` after updating. If your database still holds any of these, it saves a copy of the database in `backups/`, then rebuilds them out of columns and text. Older versions of a page in its history lose them. Do not use `npm run dev` for the first start: it would ask to delete the old content.

## Update a copy you already have

Do this if you ran an earlier version of the site and want the new pages. It changes the layout of your database, and asks you some questions while doing it.

**What you lose.** The old kind of page text and pictures (the "Sections" on a page in the admin) is replaced by rows and columns:

- Headings and text you typed into page sections are **deleted**, including drafts and earlier versions.
- Pictures you placed in page sections are no longer shown. The picture files stay under Media.
- The pages themselves stay, but show only their title.

Your products, orders, logins, Media, header and footer are kept. If you typed anything into a page that you want to keep, open the page in the admin and copy it somewhere **before** you start.

**Steps**, in PowerShell, in the project folder:

1. If the site is running, click its window and press `Ctrl+C`.
2. `git pull` gets the new version.
3. Make sure Docker Desktop is running, then `docker start sugar-db` starts the database.
4. Optional, to keep a backup of the database:

       docker exec sugar-db pg_dump -U postgres -Fc -f /tmp/before-update.dump postgres
       docker cp sugar-db:/tmp/before-update.dump "$HOME/before-update.dump"

   This saves `before-update.dump` in your user folder, outside the project. It holds private data (customer orders and login password hashes): never commit it, send it or put it in the project folder. It does not include your pictures and files, which are in the `media` folder; copy that folder somewhere safe too if you want them backed up.

   **To restore it**, only if something went wrong. This replaces the whole database with the backup, so anything added since is lost. Stop the site first (`Ctrl+C`), then:

       docker cp "$HOME/before-update.dump" sugar-db:/tmp/before-update.dump
       docker exec sugar-db pg_restore -U postgres --clean --if-exists --create -d template1 /tmp/before-update.dump

   The restored database has the old layout, so `npm run seed` will ask the questions below again.

5. `npm install`
6. `npm run seed`, and answer the questions below.

**The questions.** First come many like this (about 80):

    Is pages_blocks_heading table created or renamed from another table?
    ❯ + pages_blocks_heading                        create table
      ~ _pages_v_blocks_text › pages_blocks_heading rename table
      ~ pages_blocks_text › pages_blocks_heading    rename table

Every time, press `Enter`, which picks **create table**. The names change from question to question; the answer does not. Do not hold the key down: the last question needs a different answer. It looks like this (the number counts your own old sections):

    Warnings detected during schema push:
    · You're about to delete _pages_v_blocks_text table with 3 items
    · You're about to delete pages_blocks_text table with 3 items
    DATA LOSS WARNING: Possible data loss detected if schema is pushed.
    Accept warnings and push schema to database? (y/N)

This is the old page text described above. Type `y` to go on. If you press `n` or `Enter` instead, nothing is changed, and you can run `npm run seed` again later. You may not see this question if you never typed any page text. If it names any table without `blocks_text` in it, answer `n` and ask for help.

When it has finished it prints how many pages, posts and products it added. Then `npm run dev` and open http://localhost:3000.

**Pages you made yourself.** The seed never overwrites a page, post or product that is already there. If you had created a page at an address the site uses, such as `weddings` or `contact`, yours is kept, and it is now blank. To get the real one, delete yours under Pages in the admin, then run `npm run seed` again. A product you made by hand with the same name as a copied one, at a different address, will appear twice: delete one of them under Products. In the same way, later changes to the content that comes with the site do not reach pages you already have.

## What is on the site

The content of https://sugarcoatedbylisa.ie: its public pages, 12 blog posts and the cake school welcome post, 11 products, the blog list and the shop. It is kept in `src/seed` (words as JSON, pictures and PDFs beside them), so loading it needs no internet.

Not built yet:

- Signing in, membership, member-only pages and customer accounts. Links to `/login` and `/membership-options` lead to "page not found".
- Forms are edited under **Forms** in the admin. A page shows one with a Form item that links to it, so a change shows everywhere the form is used.
- No analytics or marketing scripts.

What comes next, in order, is in [docs/TODO.md](docs/TODO.md).

Every file you upload in the admin is public: anyone can open it, and anyone can get a list of all of them. Do not add files you sell or members-only files there; those you sell go under **Products**, **Private files**.

Left out on purpose, so the owner should check them:

- Recipe packs that are for sale, and downloads meant for members, are not in this repository, which is public. Their buttons stay hidden. Adding a file to one makes that file public (see above).
- Kid's Corner, Business Resources and Cake Decoration Guides are for members, so they only show a "Membership Required" notice, like Recipes. If your database already has an old copy of one, delete that page in the admin and run `npm run seed`. Deleting a page does not delete its files: remove the PDFs under Media too.
- Some pictures that appear to be other people's work were not copied.
- One blog post links to a wedding cake tasting box product that is missing on the live site too.

## Orders and customers

The admin opens on what needs doing: new enquiries, what is late, due today and in the next 7 days, deposits still to come and what is owed.

- **Enquiries** holds what people send through the forms. **Make an order** turns one into an order with their details filled in. Close those that lead nowhere.
- **Orders** can also be made by hand, for something agreed on WhatsApp or Instagram. They show as a list, with a search, or as a calendar. Leave the price empty until it is agreed.
- **Copy payment link**, on an order, copies a private address to send to that customer. They can pay the deposit or the whole price, and later the rest. **Make a new link** stops the old one working. With **They choose: collect or delivery**, the customer picks on that page before paying, and the price of delivery is added.
- **Record a payment made another way** takes any amount in cash, by bank transfer or otherwise, and money given back. **Nothing more to pay** counts an order as paid whatever was recorded.
- **Customers** holds their details, orders and your notes. Deleting one removes their details and enquiries for good, and keeps only the amounts and dates of their orders.

An order with payments can be cancelled but not deleted. The first `make` after updating removes the deposits that anyone could open in the shop, and their buttons on the pages. Their old addresses lead to the matching page.

## Shop

Each product has a **type**, and its form asks only for what that needs. A line at the top says whether it can be ordered, and what is missing if not.

### Types of product

**Types of product**, a tab of **Products**, holds what is sold: celebration cakes, wedding cakes, parties, classes and events, private classes, shop items, recipes and downloads, and gift cards. Rename them, change them, or add your own; nothing in the code has to change. Each has its place in the menu, under **Orders**, **Products** and **Emails**.

A type says how people get it (collected or delivered, on a date, as files or as a gift card code), whether it is bought on the website or asked about first, the usual deposit, delivery price and notice, when the rest is due, and which emails go with it. A new product or order starts with these, and each can still be changed. Changing a type changes nothing on orders that were already made. A type that is in use cannot be deleted: tick **No longer used** instead.

Another way of handing something over, such as a subscription or postage by weight, does need code.

### What a product can be

- **Something you make**: with days' notice and collection days, or a list of days. It can be collected, delivered at a price, or both, so that the customer picks. It can cost a deposit now and the rest later.
- **A class or event**: with dates, and places if you want them counted. A price of 0 makes it free. People can book and pay on the website, book there and pay on the day, or just come, such as to a market. **Who is coming** lists the bookings of each date, and adds one by hand. Cancelling an order frees its places.
- **Files to download**: people get them on their order's page once it is paid. Upload them under **Products**, **Private files**, or on the product, never under **Pictures and files**, which is public.
- **A gift card**: with the amounts people can choose from.
- **Something people ask about**, of any type: a card with a button to one of your pages, for custom cakes.

**What people choose or tell you** adds questions to a product: a list, a tick, words or a picture. Lists and ticks can cost extra. **In the shop from / until** is for something seasonal. **Sections of the shop**, a tab of **Products**, can be added and named, and one with nothing to show is hidden.

Customers put things in a **basket** and pay for all of it at once. It becomes one order for each thing, each with its own day and its part of the payment, and the customer gets one receipt. What is delivered on the same day is charged for once, at the dearest price. A basket is kept for 14 days, but holds nothing back for them until they pay.

Someone who is paying keeps their place, or the hours their order takes, for 31 minutes. An order is made only once it is paid. The files in `private-files` are not in the database, so back up that folder as well as `media`, or the storage server if you use one.

### Hours and days off

**Working hours and days off**, under **Settings**, says how many hours there are to make things in a normal week (48 to start with), and has a calendar. Press a day to have it off, press **Week off**, or type other hours for one week. Nobody can choose a day off for collection or delivery.

- A product has **Hours of work**: what it takes to make one. A class has them too, for each date, however many come. A custom order has its own, typed on the order, which shows at once how full its week is.
- Whatever is due from a Monday to its Sunday comes out of the hours of that week. With 48 hours, that is 24 cakes of 2 hours for one Saturday, if there is nothing else that week. Cancelled orders do not count, and what someone is paying for does.
- A customer can only choose days in a week that has the time. A product that no week has time for stays in the shop in grey, and opens again by itself.
- **Can people order it?**, on a product, is for your own say: always, even when the hours are gone, or not at the moment, which shows it in grey.
- A product without hours takes none, so any number can be ordered. Orders you type yourself are never stopped: they only warn. An order counts in the week it is due, so one without a day is not counted.
- **Days it can be collected**, on a product, keeps its collection to such as Thursday to Saturday.
- A day off does not lower the hours of its week, unless the whole week is off. Type fewer hours beside it if it should.

### Events

**Coming events**, under **+ Add** in the page editor, lists every date still to come, with what it costs, how much room is left when it is nearly full, and a button to book. It fills itself from the classes and events under **Products**, and a date that has passed leaves by itself. It is on the page `/all-events`. What nobody has to book is in this list, but not in the shop.

### Gift cards and discount codes

Both are under **Gift cards and discounts**, and both are typed in the same box in the basket.

- A **gift card** that is bought shows on the customer's order page, to print or send on. It can be spent in parts, in the basket or on a payment link, and lasts at least five years, as the law asks. **Left on it** is what remains. Add one yourself if you sold it another way or before this website, and tick **Stop this card** for one that was lost. Cancelling the order it was bought with stops it too.
- To give money back to a gift card, open the order it paid for and press **Remove** beside that payment.
- A **discount code** takes a percentage or an amount off, between two days if you like. It is not taken off delivery or gift cards.

## Search engines

`/sitemap.xml` lists every page, and keeps itself up to date. Pages set to hide from search engines are left out. Prices, class dates and the bakery's details are given in the form Google reads. Addresses of the old site that changed lead to the new ones. Set `NEXT_PUBLIC_URL` to the site's real address, or they are told the wrong one.

## Emails to customers

**Emails** holds the wording and turns each on or off: a receipt (on), a reminder before the rest has to be paid and one before the day (both off). **Email the link**, on an order, sends its payment link. These are for everything; a type of product can turn one on or off, send it on another day or say it differently, in its place under **Emails** in the menu. The tab **Already sent** keeps what was said. Without an email account nothing leaves; on your own computer it is still kept there to read.

The site looks once an hour while it is running, and sends reminders between 9:00 and 20:00.

### Newsletters

The box at the bottom of the site signs people up. It adds them under **Customers**, or ticks **Gets the newsletter** on the customer they already are.

**Newsletters** in the admin is where one is made. Type the subject and save, then **Write it** opens the page editor, with what an email can hold: text, pictures, buttons, files and coming events. A file is a button that opens it, from **Pictures and files**, so anyone with the link can open it. **Check and send** shows the real email, sends you a test, and sends it to everyone.

- **Tags**, beside **Customers**, are groups of people. **Members** and **Workshops** are there to start with. Open a tag to tick who has it. A tag can also give itself to whoever orders some types of product: Workshops does so for classes. A newsletter goes to everyone who signed up, or only to those of them with some tags.
- Once it is sent, it shows who opened it. That is a guide: some email programs hide it, and some say so by themselves. People are told of it where they sign up and at the bottom of each newsletter.
- It needs an email account (below) and the site to be online, because the pictures and links are on the site.
- It goes out 100 an hour, as many email accounts stop at more. `NEWSLETTER_PER_HOUR` in `.env` changes that. If the site is restarted it goes on where it was, and nobody gets it twice.
- Every newsletter has a link to stop, which clears the tick on the customer. These links stop working if `PAYLOAD_SECRET` is changed.
- One that was sent can no longer be changed. **Duplicate** makes a new one from it.

## Forms and email

What people send through a form is kept under **Enquiries** in the admin. To have it, and a notice of each card payment, emailed too:

1. In the admin, open **Emails**, **Your email account**, and put in the address it should go to.
2. Below that, add the account the site sends from: its address and password. It is tried by sending an email to itself, stored encrypted with `PAYLOAD_SECRET`, and used at once. If that secret changes, it has to be added again. With Gmail, use an "app password" from the account's security settings.

An account can also be set in `.env` (`SMTP_HOST` and the lines below it), then restart the site. The one in the admin goes first.

A question of the kind **Photos** lets people add up to five photos. They show on the enquiry and on the order made of it, and come with the email. Only you can open them, never the public. Deleting an enquiry deletes its photos, unless an order still has them.

Entries hold people's names and contact details, so delete those no longer needed.

## The home page

It is a page like any other, at the top of **Pages**. It cannot be deleted or given another address. The first `make` after updating builds it from what the old Home Page form held.

## Copy pages from the live site again

`npm run import -- weddings blog/some-post product/some-product` re-reads those addresses from the live site and replaces their files in `src/seed`. It stops if it finds something it cannot store. Check the changes with `git diff` before keeping them. This does not change a database that already has the page: delete it in the admin and run `npm run seed`.

## Going live

- Payload only creates tables automatically outside production, and this repo has no migrations yet. `next start` (`npm start`) against an empty database makes every public page fail with a 500 error. The production database needs its tables first: run `npm run payload migrate:create`, commit the new files in `src/migrations`, then run `npm run payload migrate` against the production database on each deploy.
- Uploaded files must be on a storage server (see below), or on a disk that survives a deploy. Otherwise they are lost on the next one.
- The `Dockerfile` left over from the Payload starter template will not work as is (it needs `output: 'standalone'` in `next.config.ts`).

## Files on a storage server

Pictures and files are kept in the folders `media` and `private-files` beside the site, until `.env` names a storage server. Cloudflare R2, Amazon S3 and others speak the same language, so moving between them only changes these settings:

    S3_BUCKET=sugarcoated
    S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com
    S3_REGION=auto
    S3_ACCESS_KEY=...
    S3_SECRET_KEY=...

- A bucket is like a top folder. There are two: the one named, for pictures, and one with `-private` after its name, for what you sell. The key has to be allowed to read and write both. Leave both closed to the public: visitors ask the site for a file, and it checks whether they may have it.
- For Amazon, leave `S3_ENDPOINT` empty and set the region, for example `eu-west-1`.
- `npm run copy-files` copies what is in the folders to the storage server, and `npm run copy-files -- back` the other way. Neither deletes anything.

To try it on your own computer, stop the site and run `make storage`. It starts a storage container (`sugar-files`), copies your files to it and fills in the settings. Then `make` starts the site as usual, with its files coming from there. Look inside at http://localhost:9001. `make storage-off` brings the files back to the folders. The database is the same either way.

## Card payments

In the admin, open **Card payments** and paste the secret key of the Stripe account. It is checked with Stripe, stored encrypted with `PAYLOAD_SECRET` and never shown again, so if that secret changes the key has to be pasted again. Use a test key (`sk_test_...`) first: card 4242 4242 4242 4242 then works, and no money moves.

On a live site, set `NEXT_PUBLIC_URL` to its `https://` address **before** connecting the key, because Stripe is told then where to report payments. On your own computer Stripe cannot reach the site, so the site asks Stripe instead, when the customer returns to their payment page or the order is opened.

## Tests

The tests delete users, content and media records, so they only run against a database whose name ends in `_test`. Create it once:

    docker exec sugar-db createdb -U postgres sugar_test

Then:

    DATABASE_URL=postgres://postgres:dev@localhost:5432/sugar_test npm test

The browser tests also need port 3000 free (stop `npm run dev` first) and Playwright's browser (`npx playwright install chromium`). Test uploads go into the same `media/` folder as development.

`docker-compose.yml` is left over from the Payload starter template (it starts MongoDB) and is not used.
