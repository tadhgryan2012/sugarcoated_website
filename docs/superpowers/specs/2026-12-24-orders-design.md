# Orders, customers and payment links (stage 1)

## Why

Most custom cakes are agreed over WhatsApp, Instagram or Facebook. Lisa then sends a public deposit
link, and has to work out afterwards who paid. Nothing shows what is due, what is owed or what goes
out this week. Enquiry forms arrive as emails that have to be copied somewhere by hand.

After this stage one place in the admin answers: what is due, what is paid, what is owed, what is
going out, and who still needs an answer.

## Goals

- One order record for everything sold, whether it came from a chat, an enquiry form or the shop.
- A private payment link for each order, so every payment belongs to a named order.
- An enquiry becomes an order without retyping it.
- A list and a calendar of what is due.
- One email address, set in the admin, for the whole system.
- Usable on a phone by someone who is not technical.

## Not in this stage

2. The new shop: sections, product choices, collection dates, recipe files after payment, and generic
   cakes and cupcakes, some of them seasonal (shown between two dates).
3. Ticketed classes with limited places, and add-ons that cost extra.
4. Automatic emails to customers, including balance reminders.

Not planned: invoices, tax, stock of ingredients, reading WhatsApp or Instagram messages.

**Must not happen:** a stranger pays a deposit; one customer sees another's details; an order is
marked paid when no money arrived; an enquiry is lost.

## Approaches

1. **Into our admin (chosen).** One login, one record from enquiry to collection. Most work.
2. **A separate booking or CRM service.** Quicker, but a monthly fee, a second login, and orders kept
   apart from the site.
3. **Stripe payment links only.** Quickest, but no calendar, history or collection dates.

## What Lisa sees

The admin opens on **Today**:

    NEW ENQUIRIES (2)
    Sarah K.    Wedding cake enquiry      2 hours ago   [ Open ]
    Tom B.      Party enquiry             yesterday     [ Open ]

    LATE        Mary D.   Birthday cake   was Tue 11    €95 owed
    TODAY       Aoife M.  Communion cake  Collect 4pm   Paid
    THIS WEEK   John K.   Wedding cake    Deliver Sat   €400 owed
    WAITING FOR A DEPOSIT
                Ciara P.  Unicorn cake    for 2 May     €25 to pay

    Owed to you: €495            [ + New order ]  [ All orders ]  [ Calendar ]

- **All orders** can be searched by name and filtered: owed, deposit not paid, going out, finished.
- **Calendar** shows a month, each order on its date, coloured by whether it is paid. On a phone it
  is a list by day.

### An order

| Part | Notes |
|---|---|
| Customer | Choose one or add one on the spot. Only a name is needed |
| What it is | Custom cake, party or class, product, other; and a short title |
| Details | Free text and links. No pictures yet: everything in Media is public |
| Due | Date and time; collect, or deliver to an address |
| Extras | Any number, each with a name and a price, added to the total |
| Price and deposit | Deposit left empty is worked out by kind: wedding €100, celebration €25, party €50, class €100 |
| Balance due by | Left empty: two weeks before for weddings, otherwise the due date |
| Progress | Agreed, Making, Ready, Finished, Cancelled |
| Payments | Each with any amount, a date and how: website, cash, bank transfer, card machine, other |
| Fully paid | A tick that settles the order whatever has been recorded |

What is paid and owed is added up from the payments and never typed. Card payments are added by the
site and cannot be edited. Cash and bank transfers are added by hand. A refund is made in Stripe and
entered by hand as money returned.

**Copy payment link** copies the private link to paste into a chat. **Make a new link** stops the old
one working, for one sent to the wrong person.

### Customers

Name, email, phone, where they usually message, and notes, with their orders and enquiries below.
Email can be empty until they pay. Deleting a customer removes their details and enquiries; their
orders keep the amounts and dates but no name, so the accounts still add up.

### Enquiries

**Form entries** becomes **Enquiries**, each marked New, Order made or Closed. **Make an order** opens
a new order with the customer, kind, title and all the answers filled in. Dates on the forms are typed
freely ("mid June"), so the typed words are shown beside the date box and Lisa picks the real one.
Messages from the Contact form can be closed without an order.

The customer is matched by email address, so someone who enquired before is not added twice. A
customer is only created once an order is made, so junk enquiries do not fill the list.

### One email address

**Form emails** becomes **Email**. That address gets new enquiries and a notice of each payment, and
is where replies go when stage 4 emails customers.

## What the customer sees

The link opens a page on the site with their first name, what they ordered, the date, price, paid so
far and what is owed. They accept the terms and pay by card through Stripe, which asks for their email; it is
added to the customer if theirs was not known. Before the deposit is paid they can pay the deposit or everything; afterwards, the
balance. Once paid it says so, and works as a receipt.

It never shows their address, phone, email, Lisa's notes or other orders. The address is long and
random, is hidden from search engines, and shows "This link is no longer in use" if replaced or the
order was cancelled.

## Rules for payments

- A card payment counts only when Stripe says so: by its signed message, or when the site asks Stripe
  directly. Nothing the browser says counts.
- Payments are records of their own, so saving an order cannot overwrite one that has just arrived.
- An order with payments cannot be deleted, only cancelled.
- The same message arriving twice counts once.
- The amount comes from the order, never from the browser.
- If two payments still get through, both are recorded and the order shows as overpaid.
- If the email given to Stripe belongs to an existing customer, the order moves to them.
  Nothing about that customer is shown or changed.

## The Stripe account

Lisa pastes her Stripe key under **Card payments** in the admin. It is checked with Stripe, stored
encrypted, and never shown again or sent to a browser: the page shows only its last four characters
and whether it is a test key. On a live site the message address is set up in Stripe automatically.

## Changes to what is there

- The four general deposit items and the private class deposit leave the shop. The buttons to them on
  the wedding, celebration cake and party pages go too. The Communion package stays: it is a fixed
  package with set dates, and moves to the new shop in stage 2.
- Existing databases are updated by `make`, after its usual backup. Existing orders become finished
  orders with one card payment, and form entries become enquiries.
- Buying from the current shop keeps working and now creates one of these orders.
- Orders, customers and enquiries can only be read by someone signed in.

## Checks

- Sums: paid, owed, overpaid, refunded, cancelled; money is counted in whole cents.
- Stripe: bad signature, repeated message, unpaid session, order changed or deleted meanwhile.
- The payment page leaks nothing, and refuses old, cancelled and made-up links.
- Enquiry to order for every form that comes with the site.
- Lisa's whole path in a browser, on a computer and at 390px: enquiry, order, link, payment, due list.
- An update from the current version's database.

## Needed from Lisa

- A Stripe account before real payments. It can all be built and tried with Stripe's test mode.
- The email account from the forms work, for notices.
- Two wording changes. The terms say "No further payment reminders will be sent", which stage 4 would
  contradict, and that balances are paid "by bank transfer or cash", which card payments change now.
- The privacy policy has to mention that customer and order details are kept.

## Left to the builder

Table layout, component structure, the look of the calendar, and how the admin's own screens are
extended, provided the visual editor and page tree keep working.
