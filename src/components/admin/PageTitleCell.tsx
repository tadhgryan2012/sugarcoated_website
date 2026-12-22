'use client'

import React from 'react'

export function PageTitleCell({
  cellData,
  rowData,
}: {
  cellData?: string
  rowData: { id: number }
}) {
  return <a href={`/visual-editor/${rowData.id}`}>{cellData || 'No title'}</a>
}
