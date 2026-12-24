'use client'

import { createContext, useContext } from 'react'

/** What is being made. A newsletter can hold less than a page: emails cannot do as much. */
export type Kind = 'page' | 'newsletter'
export const KindContext = createContext<Kind>('page')
export const useKind = () => useContext(KindContext)
