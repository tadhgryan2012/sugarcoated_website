import type { GlobalConfig } from 'payload'

import { CardPayments } from './CardPayments'
import { Footer } from './Footer'
import { FormSettings } from './FormSettings'
import { Header } from './Header'

export const globals: GlobalConfig[] = [Header, Footer, FormSettings, CardPayments]
