'use client'

import { Puck } from '@puckeditor/core'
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

export function VisualEditor({ id, title, data }: { id: number; title: string; data: PuckData }) {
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
        { width: 768, label: 'Tablet', icon: 'Tablet' },
        { width: 1280, label: 'Computer', icon: 'Monitor' },
      ]}
      overrides={{
        iframe: Canvas,
        headerActions: ({ children }) => (
          <>
            <span role="status">{status}</span>
            <a href={`/admin/collections/pages/${id}`}>Back to the form</a>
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
