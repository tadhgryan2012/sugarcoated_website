import React from 'react'

import type { TableBlock } from '@/payload-types'

export function Table({ rows }: TableBlock) {
  const lines = (rows ?? [])
    .filter((row) => row.cells?.trim())
    .map((row) => row.cells!.split('\n').map((cell) => cell.trim()))
  if (!lines.length) return null

  return (
    // It can be wider than a phone, so it scrolls by itself, also with the keyboard.
    <div className="block-table" role="region" aria-label="Table" tabIndex={0}>
      <table>
        <tbody>
          {lines.map((cells, r) => (
            <tr key={r}>
              {cells.map((cell, c) => (
                <td key={c}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
