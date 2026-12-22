'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import React from 'react'

export function VisualEditorLink() {
  const { id } = useDocumentInfo()
  if (!id) return null
  return (
    <a className="btn btn--style-primary btn--size-small" href={`/visual-editor/${id}`}>
      Edit page
    </a>
  )
}
