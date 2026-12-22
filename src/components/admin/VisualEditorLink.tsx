'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import React from 'react'

export function VisualEditorLink() {
  const { id } = useDocumentInfo()
  if (!id) return null
  return (
    <a className="btn btn--style-secondary btn--size-small" href={`/visual-editor/${id}`}>
      Edit visually
    </a>
  )
}
