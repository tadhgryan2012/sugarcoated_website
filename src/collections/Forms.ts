import type { CollectionConfig } from 'payload'

import { select } from '../blocks'
import { seedKey } from '../lib/seedKey'

/** Each form is kept here once. Pages show it with a Form item that links to it. */
export const Forms: CollectionConfig = {
  slug: 'forms',
  admin: {
    useAsTitle: 'title',
    description: 'A change to a form shows on every page that uses it.',
  },
  access: { read: () => true },
  fields: [
    seedKey,
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Name of the form',
      admin: { description: 'Only you see this, when you choose a form for a page' },
    },
    { name: 'note', type: 'text', label: 'Small print above the questions' },
    {
      name: 'fields',
      type: 'array',
      label: 'Questions on the form',
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        { name: 'label', type: 'text', label: 'Question' },
        select(
          'type',
          'Kind of answer',
          [
            { label: 'Short answer', value: 'text' },
            { label: 'First and last name', value: 'name' },
            { label: 'Email address', value: 'email' },
            { label: 'Phone number', value: 'tel' },
            { label: 'Long answer', value: 'textarea' },
            { label: 'Pick from a list', value: 'select' },
            { label: 'Tick box', value: 'checkbox' },
            { label: 'Several tick boxes', value: 'checkboxes' },
            { label: 'Date', value: 'date' },
            { label: 'Number', value: 'number' },
            { label: 'Photos', value: 'photos' },
          ],
          'text',
        ),
        { name: 'required', type: 'checkbox', label: 'Must be answered' },
        {
          name: 'options',
          type: 'textarea',
          label: 'Choices',
          admin: {
            description:
              'For "Pick from a list" and "Several tick boxes". Put each choice on its own line.',
          },
        },
        {
          name: 'ticked',
          type: 'checkbox',
          label: 'Already ticked',
          admin: { condition: (_, question) => question?.type === 'checkbox' },
        },
        { name: 'help', type: 'textarea', label: 'Small print under the box' },
        { name: 'placeholder', type: 'text', label: 'Example shown inside the empty box' },
        select(
          'width',
          'Box width',
          [
            { label: 'Full', value: 'full' },
            { label: 'Half, two side by side', value: 'half' },
          ],
          'full',
        ),
      ],
    },
    { name: 'submitLabel', type: 'text', label: 'Words on the send button' },
  ],
}
