import type { GlobalConfig } from 'payload'

import { CardPayments } from './CardPayments'
import { Footer } from './Footer'
import { FormSettings } from './FormSettings'
import { CustomerEmails } from './CustomerEmails'
import { Header } from './Header'
import { ShopSettings } from './ShopSettings'

export const globals: GlobalConfig[] = [
  Header,
  Footer,
  ShopSettings,
  CardPayments,
  FormSettings,
  CustomerEmails,
]
