import type { CollectionConfig } from 'payload'

import { rows } from '../fields/rows'
import { copySlug, publishedOnly, validatePath } from '../lib/content'
import { hideFromSearch } from '../fields/hideFromSearch'
import { seedKey } from '../lib/seedKey'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status'],
    components: {
      edit: { beforeDocumentControls: ['/components/admin/VisualEditorLink#VisualEditorLink'] },
    },
  },
  access: { read: publishedOnly },
  versions: { drafts: { autosave: { interval: 800 } } },
  fields: [
    seedKey,
    hideFromSearch,
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Page title',
      // Clicking a page in the list goes straight to the page itself.
      admin: { components: { Cell: '/components/admin/PageTitleCell#PageTitleCell' } },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      label: 'Web address',
      validate: validatePath,
      hooks: { beforeDuplicate: [copySlug] },
      admin: {
        description:
          'What comes after the site name, without a / at the start or end, e.g. weddings',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Summary for search engines',
      admin: { description: 'A sentence or two shown under the page title in search results' },
    },
    {
      name: 'plainPage',
      type: 'checkbox',
      label: 'Without the site menu and footer',
      admin: { description: 'For a page about one event, with its own banner' },
    },
    // Laid out on the page itself, so the form does not show it.
    { ...rows, admin: { ...rows.admin, hidden: true } },
  ],
}
