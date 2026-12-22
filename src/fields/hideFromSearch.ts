import type { CheckboxField } from 'payload'

/** The page stays open to anyone with the link; search engines are asked not to list it. */
export const hideFromSearch: CheckboxField = {
  name: 'hideFromSearch',
  type: 'checkbox',
  label: 'Hide from search engines',
  admin: {
    position: 'sidebar',
    description:
      'Google and other search engines are asked not to show it. Anyone with the link can still open it.',
  },
}
