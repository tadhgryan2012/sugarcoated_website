import type { GlobalConfig } from 'payload'

export const FormSettings: GlobalConfig = {
  slug: 'form-settings',
  label: 'Form emails',
  access: {
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: 'sendTo',
      type: 'email',
      label: 'Send form entries to this email address',
      admin: {
        description:
          'Every entry is also kept under Form entries. Emails only leave once the site has been given an email account to send from.',
      },
    },
  ],
}
