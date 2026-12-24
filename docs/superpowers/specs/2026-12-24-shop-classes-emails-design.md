# Shop, classes and customer emails

Stages 2 to 4 of the orders work. Everything is set by the admin, with no code.

## Shop

- **Shop sections** are records of their own (name, address, words, place), so that a seasonal one can be added. A section with nothing to show is hidden.
- A product is one of four kinds: made to order, class, download, or something to ask about. The last has a button to a page and is never paid for, which is how custom cakes are listed.
- **Choices** on a product: pick one, tick, short or long answer, picture. Picks and ticks may cost extra.
- When it is ready: any day after so many days' notice, on chosen weekdays; or only on listed days; or no day. **Shop settings** holds the days off.
- Seasonal products show from one day until another. A product can cost a deposit now and the rest later.
- One product is bought at a time, in any number.

## Buying

- The server works out the price and checks every answer. What was asked is kept as a `checkouts` record until it is paid; only then is it an order, so unpaid attempts never show in the admin.
- An open checkout holds its places or stock for 31 minutes, which is when its Stripe page closes. Among checkouts at once, the lowest id wins.
- Coming back from Stripe asks Stripe about the payment, so no message from Stripe is needed on your own computer.
- The customer lands on the order's own private page, which also has any files bought.
- Files that are sold and pictures from customers are in `private-files`, readable by staff only. Pictures are re-made by the server, so that nothing else can be uploaded.

## Classes

- A class has dates, each with a number of places. Places taken are always counted from the orders, so cancelling an order frees them.
- The class lists who is coming, and a booking can be added by hand.

## Customer emails

- Four emails with wording the admin can change: the payment link (sent by hand), a receipt, a reminder before the rest is due, and a reminder before the day.
- Reminders start off. The site looks once an hour and sends between 9:00 and 20:00 in Ireland.
- Each is recorded with a unique key before it is sent, so that none goes twice.
