import type { CollectionConfig } from 'payload'

/** What visitors have sent through the forms. Kept here whether or not the email gets through. */
export const FormEntries: CollectionConfig = {
  slug: 'form-entries',
  labels: { singular: 'Form entry', plural: 'Form entries' },
  admin: {
    useAsTitle: 'summary',
    defaultColumns: ['summary', 'form', 'createdAt', 'emailed'],
    description: 'What people have sent through your forms, newest first.',
  },
  // Only the site itself adds one, after checking it. Only someone signed in sees or removes one.
  access: {
    create: () => false,
    read: ({ req }) => Boolean(req.user),
    update: () => false,
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'summary', type: 'text', label: 'From' },
    { name: 'form', type: 'text', label: 'Which form' },
    {
      name: 'answers',
      type: 'array',
      labels: { singular: 'Answer', plural: 'Answers' },
      fields: [
        { name: 'question', type: 'text' },
        { name: 'answer', type: 'textarea' },
      ],
    },
    { name: 'emailed', type: 'checkbox', label: 'Sent by email' },
  ],
}
