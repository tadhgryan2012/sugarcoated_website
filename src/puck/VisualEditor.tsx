'use client'

import { createUsePuck, Puck } from '@puckeditor/core'
import React, { useEffect, useRef, useState } from 'react'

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

const usePuck = createUsePuck()

/** The settings at the side are only there while something is picked. */
function SettingsWhenPicked() {
  const picked = usePuck((puck) => Boolean(puck.selectedItem))
  const dispatch = usePuck((puck) => puck.dispatch)
  useEffect(() => {
    dispatch({ type: 'setUi', ui: { rightSideBarVisible: picked, leftSideBarVisible: false } })
  }, [picked, dispatch])
  return null
}

type Props = {
  id: number
  title: string
  data: PuckData
  metadata: { header: unknown; footer: unknown; plain: boolean }
}

export function VisualEditor({ id, title, data, metadata }: Props) {
  const latest = useRef<PuckData>(data)
  const [status, setStatus] = useState('')
  const [unsaved, setUnsaved] = useState(false)

  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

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
    setUnsaved(false)
    setStatus(publish ? 'Published' : 'Draft saved')
  }

  return (
    <Puck
      config={config}
      data={data as never}
      headerTitle={title}
      metadata={metadata as never}
      ui={{ leftSideBarVisible: false, rightSideBarVisible: false }}
      onChange={(next) => {
        // Puck also reports when it first loads, before anything has been done.
        if (JSON.stringify(fromPuck(next as never)) === JSON.stringify(fromPuck(latest.current))) {
          return
        }
        latest.current = next as never
        setUnsaved(true)
        setStatus('')
      }}
      onPublish={() => void save(true)}
      viewports={[
        { width: 390, label: 'Phone', icon: 'Smartphone' },
        { width: 1280, label: 'Computer', icon: 'Monitor' },
      ]}
      overrides={{
        iframe: Canvas,
        headerActions: ({ children }) => (
          <>
            <SettingsWhenPicked />
            <span role="status">{status}</span>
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
