import type { Metadata } from 'next'
import React from 'react'

import { fonts } from '@/lib/fonts'
import '@puckeditor/core/puck.css'
import '../(frontend)/styles.css'
import './editor.css'

export const metadata: Metadata = { title: 'Visual editor', robots: { index: false } }

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fonts}>
      <body>{children}</body>
    </html>
  )
}
