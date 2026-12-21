'use client'

import React, { useEffect, useRef, useState } from 'react'

/** Slides its content in from one side, the first time it is scrolled into view. */
export function Reveal({
  from,
  className,
  children,
}: {
  from: 'left' | 'right'
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    // Browsers old enough to lack this also ignore the CSS that hides the content.
    if (!('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setShown(true)
      observer.disconnect()
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])

  // The outer box stays put, so the observer sees it where the content will end up.
  return (
    <div ref={ref} className={className}>
      <div className="reveal" data-from={from} data-shown={shown}>
        {children}
      </div>
    </div>
  )
}
