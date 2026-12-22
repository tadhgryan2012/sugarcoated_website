import { useSyncExternalStore } from 'react'

/* A + drawn on the page asks the bar above that box to open its chooser. */

let asked: string | null = null
const listeners = new Set<() => void>()

export function ask(id: string | null) {
  asked = id
  listeners.forEach((listener) => listener())
}

export const useAsked = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => asked,
    () => null,
  )
