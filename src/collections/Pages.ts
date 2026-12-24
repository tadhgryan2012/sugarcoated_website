import { APIError, type CollectionConfig } from 'payload'

import { rows } from '../fields/rows'
import { copySlug, publishedOnly, validatePath } from '../lib/content'
import { hideFromSearch } from '../fields/hideFromSearch'
import { seedKey } from '../lib/seedKey'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    group: 'Website',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status'],
    components: {
      // A tree that follows the site menu, instead of a table.
      views: { list: { Component: '/components/admin/PageTree#PageTree' } },
      edit: { beforeDocumentControls: ['/components/admin/VisualEditorLink#VisualEditorLink'] },
    },
  },
  access: { read: publishedOnly },
  versions: { drafts: { autosave: { interval: 800 } } },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        // Only for emptying a database to fill it again.
        if (req.context.removingEverything) return
        const page = await req.payload.findByID({ collection: 'pages', id, depth: 0, req })
        if (page.slug === 'home') {
          throw new APIError('The home page cannot be deleted.', 400, null, true)
        }
      },
    ],
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (originalDoc?.slug === 'home' && data?.slug && data.slug !== 'home') {
          throw new APIError('The address of the home page cannot be changed.', 400, null, true)
        }
        return data
      },
    ],
  },
  fields: [
    seedKey,
    hideFromSearch,
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Page title',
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
