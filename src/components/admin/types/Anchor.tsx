'use client'

import React, { useEffect, useRef } from 'react'

/** Where the menu goes to for the emails of a type. */
export function Anchor() {
  const here = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const go = () =>
      window.location.hash === '#emails' && here.current?.scrollIntoView({ block: 'start' })
    // Once the fields above it have their height.
    const later = setTimeout(go, 300)
    window.addEventListener('hashchange', go)
    return () => {
      clearTimeout(later)
      window.removeEventListener('hashchange', go)
    }
  }, [])
  return <div ref={here} id="emails" className="type-anchor" />
}
