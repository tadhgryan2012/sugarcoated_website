import type { GlobalConfig } from 'payload'

export const FormSettings: GlobalConfig = {
  slug: 'form-settings',
  admin: { group: 'Settings' },
  label: 'Email',
  access: {
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: 'sendTo',
      type: 'email',
      label: 'Your email address',
      admin: {
        description:
          'Enquiries and notices of payments go here. Enquiries are also kept under Enquiries. Emails only leave once the site has been given an email account to send from.',
      },
    },
  ],
}
