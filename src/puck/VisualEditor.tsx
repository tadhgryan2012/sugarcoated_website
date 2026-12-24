'use client'

import { ActionBar, Puck } from '@puckeditor/core'
import React, { useEffect, useRef } from 'react'

import { BoxActions } from './add'
import { config } from './config'
import { fromPuck, type PuckData } from './convert'

/** The editor's canvas is a document of its own, so it needs the site's lettering put on it. */
function Canvas({
  children,
  document: canvas,
}: {
  children: React.ReactNode
  document?: Document
}) {
  useEffect(() => {
    canvas?.documentElement.setAttribute('class', window.document.documentElement.className)
  }, [canvas])
  return <>{children}</>
}

/**
 * Everything that can be done to the box that is clicked, in one bar above it. It is declared
 * out here so that it stays the same one, and keeps its chooser open, as the editor redraws.
 */
function BoxBar({
  children,
  parentAction,
}: {
  children?: React.ReactNode
  parentAction?: React.ReactNode
}) {
  return (
    // Pressing on the bar leaves the cursor in the words being typed. Otherwise B, I and U go as
    // the button is pressed, the bar shifts, and the press lands on nothing.
    <div onMouseDown={(event) => event.preventDefault()}>
      <ActionBar>
        {/* What is picked is named at the side, which leaves the bar narrow enough to fit. */}
        <ActionBar.Group>{parentAction}</ActionBar.Group>
        <ActionBar.Group>{children}</ActionBar.Group>
        <BoxActions />
      </ActionBar>
    </div>
  )
}

type Props = {
  id: number
  title: string
  data: PuckData
  metadata: { header: unknown; footer: unknown; plain: boolean }
}

export function VisualEditor({ id, title, data, metadata }: Props) {
  const latest = useRef<PuckData>(data)
  // Nothing here is state: redrawing the editor takes the cursor out of the words being typed.
  const unsaved = useRef(false)
  const message = useRef<HTMLSpanElement>(null)
  const setStatus = (status: string) => {
    if (message.current) message.current.textContent = status
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  async function save(publish: boolean) {
    setStatus('Saving…')
    const response = await fetch(`/api/pages/${id}?depth=0${publish ? '' : '&draft=true'}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: fromPuck(latest.current),
        _status: publish ? 'published' : 'draft',
      }),
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      const problem = body?.errors?.[0]?.message ?? response.statusText
      setStatus(`Not saved: ${problem}`)
      return
    }
    unsaved.current = false
    setStatus(publish ? 'Published' : 'Draft saved')
  }

  return (
    <Puck
      config={config}
      data={data as never}
      headerTitle={title}
      metadata={metadata as never}
      // The settings stay open, so the page does not change size as things are picked.
      ui={{ leftSideBarVisible: false, rightSideBarVisible: true }}
      onChange={(next) => {
        // Puck also reports when it first loads, before anything has been done.
        if (JSON.stringify(fromPuck(next as never)) === JSON.stringify(fromPuck(latest.current))) {
          return
        }
        latest.current = next as never
        unsaved.current = true
        setStatus('')
      }}
      onPublish={() => void save(true)}
      viewports={[
        { width: 390, label: 'Phone', icon: 'Smartphone' },
        { width: 1280, label: 'Computer', icon: 'Monitor' },
      ]}
      overrides={{
        iframe: Canvas,
        actionBar: BoxBar,
        headerActions: ({ children }) => (
          <>
            <span role="status" ref={message} />
            {/* Full page loads, so that the admin reads what has just been saved. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/admin/collections/pages">All pages</a>
            <a href={`/admin/collections/pages/${id}`}>Page settings</a>
            <button type="button" onClick={() => void save(false)}>
              Save draft
            </button>
            {children}
          </>
        ),
      }}
    />
  )
}
