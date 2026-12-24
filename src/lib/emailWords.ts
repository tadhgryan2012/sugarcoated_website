/** The emails to customers, and what they say until the admin changes it. */
export const customerEmails = {
  link: {
    name: 'Payment link',
    about: 'Sent when you press "Email the link" on an order.',
    subject: 'Your order: {order}',
    message:
      'Hello {name},\n\nThank you for your order: {order}.\n\nYou can see it and pay here:\n{link}\n\nLisa\nSugarcoated by Lisa',
  },
  receipt: {
    name: 'Payment received',
    about: 'Sent when someone pays by card on the website.',
    subject: 'Thank you, your payment was received',
    message:
      'Hello {name},\n\nThank you, your payment for {order} was received.\n\nPaid so far: {paid}\nStill to pay: {owed}\nDate: {date}\n\nYou can always find your order here, with anything you bought to download:\n{link}\n\nLisa\nSugarcoated by Lisa',
  },
  balance: {
    name: 'The rest has to be paid soon',
    about: 'Sent before the day the rest has to be paid, only if money is still owed.',
    subject: 'A reminder about your order: {order}',
    message:
      'Hello {name},\n\nJust a reminder that {owed} is still to be paid for {order}, by {payby}.\n\nYou can pay by card here:\n{link}\n\nIf you have already paid another way, you can ignore this.\n\nLisa\nSugarcoated by Lisa',
    days: 7,
  },
  soon: {
    name: 'The day is nearly here',
    about: 'Sent before the day of collection, delivery or the class.',
    subject: 'See you soon: {order}',
    message:
      'Hello {name},\n\n{order} is on {date}.\n\nStill to pay: {owed}\n\nYour order:\n{link}\n\nIf anything has changed, please let me know.\n\nLisa\nSugarcoated by Lisa',
    days: 2,
  },
}
export type EmailKind = keyof typeof customerEmails

export const places = {
  '{name}': 'their first name',
  '{order}': 'what it is',
  '{date}': 'the day and time',
  '{paid}': 'what they have paid',
  '{owed}': 'what is still to pay',
  '{payby}': 'when the rest has to be paid',
  '{link}': 'their private page, to see and pay the order',
}
