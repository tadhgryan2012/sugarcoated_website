import type { CollectionConfig } from 'payload'

import { copySlug, publishedOnly, validatePath } from '../lib/content'
import { rows } from '../fields/rows'
import { hideFromSearch } from '../fields/hideFromSearch'
import { seedKey } from '../lib/seedKey'

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Blog post', plural: 'Blog posts' },
  admin: {
    components: {
      edit: { beforeDocumentControls: ['/components/admin/PreviewHelper#PreviewHelper'] },
    },
    useAsTitle: 'title',
    defaultColumns: ['title', 'date', 'category', '_status'],
  },
  defaultSort: '-date',
  access: { read: publishedOnly },
  versions: { drafts: { autosave: { interval: 800 } } },
  fields: [
    seedKey,
    hideFromSearch,
    { name: 'title', type: 'text', required: true, label: 'Post title' },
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
          'What comes after the site name, without a / at the start or end, e.g. blog/my-new-cake',
      },
    },
    { name: 'date', type: 'date', required: true, label: 'Date' },
    {
      name: 'category',
      type: 'select',
      label: 'Section',
      defaultValue: 'blog',
      options: [
        { label: 'Blog', value: 'blog' },
        { label: 'Cake school', value: 'cakeschool' },
      ],
    },
    { name: 'author', type: 'text', label: 'Written by' },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      label: 'Main picture',
      admin: { description: 'Shown when the post is shared, e.g. on Facebook' },
    },
    {
      name: 'excerpt',
      type: 'textarea',
      label: 'Short introduction',
      admin: { description: 'Shown in the list of posts' },
    },
    { name: 'body', type: 'richText', label: 'Post text' },
    { name: 'spacedList', type: 'checkbox', label: 'Space between the lines of lists' },
    {
      ...rows,
      label: 'Post layout',
      admin: {
        description:
          'Only for a post with pictures side by side or buttons. Shown under the post text.',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Summary for search engines',
      admin: { description: 'A sentence or two shown under the post title in search results' },
    },
  ],
}
