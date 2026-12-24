import { useSyncExternalStore } from 'react'

const never = () => () => {}

/** Whether the page answers yet. Until then a button would do nothing, or send a form as it is. */
export const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
