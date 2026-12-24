'use client'

import { RichTextMenu } from '@puckeditor/core'
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { address } from '@/lib/links'

type Page = { id: number; title: string; slug: string }

/** Asks where the chosen words should go. */
function LinkDialog({ editor, close }: { editor: any; close: () => void }) {
  const [href, setHref] = useState<string>(editor.getAttributes('link').href ?? '')
  const [newTab, setNewTab] = useState(editor.getAttributes('link').target === '_blank')
  const [pages, setPages] = useState<Page[]>([])
  const linked = editor.isActive('link')

  useEffect(() => {
    fetch('/api/pages?limit=200&depth=0&sort=title')
      .then((response) => response.json())
      .then((found) => setPages(found.docs ?? []))
      .catch(() => {})
  }, [])

  const words = () => editor.chain().focus().extendMarkRange('link')
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    const to = address(href)
    if (to)
      words()
        .setLink({ href: to, target: newTab ? '_blank' : null })
        .run()
    else words().unsetLink().run()
    close()
  }

  return createPortal(
    <dialog
      className="chooser link-dialog"
      aria-label="Link"
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      onClose={close}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header>
        <h2>Where should these words go?</h2>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </header>
      <form onSubmit={save}>
        <label>
          One of your pages
          <select
            value={pages.some((page) => `/${page.slug}` === href) ? href : ''}
            onChange={(e) => setHref(e.target.value)}
          >
            <option value="">Choose a page</option>
            {pages.map((page) => (
              <option key={page.id} value={`/${page.slug}`}>
                {page.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Or a web address
          <input type="text" value={href} onChange={(e) => setHref(e.target.value)} />
        </label>
        <label className="tick">
          <input type="checkbox" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} />
          Open in a new tab
        </label>
        <div className="buttons">
          <button type="submit">Save link</button>
          {linked && (
            <button
              type="button"
              onClick={() => {
                words().unsetLink().run()
                close()
              }}
            >
              Remove link
            </button>
          )}
        </div>
      </form>
    </dialog>,
    window.document.body,
  )
}

/** The Link button of the text menu. Words are selected first, or the cursor put in a link. */
export function LinkButton({ editor }: { editor: any }) {
  const [asking, setAsking] = useState(false)

  return (
    <>
      <RichTextMenu.Control
        title="Link"
        icon={<span style={{ fontSize: 13 }}>Link</span>}
        onClick={() => {
          // With nothing selected there are no words to make into a link.
          if (!editor || (editor.state.selection.empty && !editor.isActive('link'))) {
            window.alert('First select the words that should be the link.')
          } else setAsking(true)
        }}
      />
      {asking && <LinkDialog editor={editor} close={() => setAsking(false)} />}
    </>
  )
}
