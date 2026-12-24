'use client'

import { useLivePreviewContext } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

/** The room left around a preview that has been shrunk to fit. */
const gap = 16

/** `rows.0.columns.1.blocks.2` is `rows-0-columns-1-blocks-row-2` in the form, and so on. */
function formId(path: string) {
  const parts = path.split('.')
  const last = parts.pop()
  return `${parts.join('-')}-row-${last}`
}

function pathOf(id: string) {
  const found = /^(rows(?:-\d+-columns(?:-\d+-blocks)?)?)-row-(\d+)$/.exec(id)
  return found && `${found[1].replaceAll('-', '.')}.${found[2]}`
}

const later = () => new Promise((done) => setTimeout(done, 60))

async function waitFor(id: string) {
  for (let tries = 0; tries < 30; tries++) {
    const element = document.getElementById(id)
    if (element) return element
    await later()
  }
  return null
}

/** Opens the rows leading to a place in the form, and scrolls to it. */
async function showInForm(path: string) {
  const parts = path.split('.')
  let element: HTMLElement | null = null
  for (let end = 2; end <= parts.length; end += 2) {
    element = await waitFor(formId(parts.slice(0, end).join('.')))
    if (!element) return
    const closed = element.querySelector('.collapsible')
    if (closed?.classList.contains('collapsible--collapsed')) {
      closed.querySelector<HTMLElement>('.collapsible__toggle')?.click()
    }
    // The form only draws what has been scrolled to, so go there before looking inside it.
    element.scrollIntoView({ block: 'start' })
  }
  element?.classList.add('editing-now')
  setTimeout(() => element?.classList.remove('editing-now'), 2000)
}

/** The editor draws its panes a moment after this, so look until they are there. */
function useElement(selector: string) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const look = setInterval(() => setElement(document.querySelector<HTMLElement>(selector)), 250)
    return () => clearInterval(look)
  }, [selector])
  return element
}

/** Fits the whole preview into its pane, and links places in the form with places on the page. */
export function PreviewHelper() {
  const { breakpoint, iframeRef, isLivePreviewing, size } = useLivePreviewContext()
  const { width, height } = size
  const pane = useElement('.live-preview-window')
  const area = useElement('.live-preview-window__main')

  // The panes start below the title until it is scrolled away, so size them to what shows.
  useEffect(() => {
    if (!pane || !isLivePreviewing) return
    const measure = () => {
      const room = window.innerHeight - pane.getBoundingClientRect().top
      document.documentElement.style.setProperty('--pane-height', `${room}px`)
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      document.documentElement.style.removeProperty('--pane-height')
    }
  }, [pane, isLivePreviewing])

  useEffect(() => {
    if (!area || !isLivePreviewing || !breakpoint || breakpoint === 'responsive') return

    const fit = () => {
      const room = { width: area.clientWidth - 2 * gap, height: area.clientHeight - 2 * gap }
      if (!width || !height || room.width <= 0 || room.height <= 0) return
      // A phone keeps its shape. A computer screen uses all the height there is.
      const phone = width < 700
      const scale = Math.min(1, room.width / width, phone ? room.height / height : 1)
      area.style.setProperty('--fit-width', `${width}px`)
      area.style.setProperty('--fit-height', `${phone ? height : room.height / scale}px`)
      area.style.setProperty('--fit-scale', String(scale))
      area.classList.add('fitted')
    }
    const watcher = new ResizeObserver(fit)
    watcher.observe(area)
    return () => {
      watcher.disconnect()
      area.classList.remove('fitted')
    }
  }, [area, breakpoint, width, height, isLivePreviewing])

  useEffect(() => {
    const fromPreview = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      if (event.data?.type === 'sugar-edit') void showInForm(String(event.data.path))
    }
    // Only what a person does, not the clicks made above to open a row.
    const fromForm = (event: Event) => {
      if (!event.isTrusted || !(event.target instanceof Element)) return
      let element = event.target.closest('[id*="-row-"]')
      while (element && !pathOf(element.id)) {
        element = element.parentElement?.closest('[id*="-row-"]') ?? null
      }
      if (!element) return
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'sugar-show', path: pathOf(element.id) },
        window.location.origin,
      )
    }
    window.addEventListener('message', fromPreview)
    document.addEventListener('focusin', fromForm)
    document.addEventListener('click', fromForm)
    return () => {
      window.removeEventListener('message', fromPreview)
      document.removeEventListener('focusin', fromForm)
      document.removeEventListener('click', fromForm)
    }
  }, [iframeRef])

  return null
}
