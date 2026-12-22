'use client'

import { useEffect } from 'react'

/** The part of the page a path such as `rows.0.columns.1.blocks.2` names. */
function find(path: string) {
  const marker = document.querySelector(`template[data-edit="${CSS.escape(path)}"]`)
  if (marker) {
    const next = marker.nextElementSibling
    return next && next.tagName !== 'TEMPLATE' ? next : marker.parentElement
  }
  const [, row, , column] = path.split('.')
  const section = document.querySelectorAll('.rows > section')[Number(row)]
  if (column === undefined) return section
  return section?.querySelectorAll('.row-inner > .column')[Number(column)]
}

/** The path of what was clicked: a block if it was in one, otherwise its row. */
function pathAt(target: Element) {
  let element: Element | null = target
  while (element && !element.parentElement?.classList.contains('column')) {
    element = element.parentElement
  }
  for (let before = element?.previousElementSibling; before; before = null) {
    if (before instanceof HTMLTemplateElement) return before.dataset.edit
  }
  const section = target.closest('.rows > section')
  if (!section) return null
  return `rows.${Array.from(section.parentElement!.children).indexOf(section)}`
}

/** Inside the admin's preview, links places on the page with places in the form. */
export function PreviewLinks() {
  useEffect(() => {
    const clicked = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      // Following a link would leave the page being edited.
      if (event.target.closest('a')) event.preventDefault()
      const path = pathAt(event.target)
      if (path) window.parent.postMessage({ type: 'sugar-edit', path }, window.location.origin)
    }
    const show = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'sugar-show') return
      const element = find(String(event.data.path))
      if (!element || element.classList.contains('editing-now')) return
      document.querySelector('.editing-now')?.classList.remove('editing-now')
      element.classList.add('editing-now')
      element.scrollIntoView({ block: 'center', behavior: 'smooth' })
      setTimeout(() => element.classList.remove('editing-now'), 2000)
    }
    document.addEventListener('click', clicked, true)
    window.addEventListener('message', show)
    return () => {
      document.removeEventListener('click', clicked, true)
      window.removeEventListener('message', show)
    }
  }, [])

  return null
}
