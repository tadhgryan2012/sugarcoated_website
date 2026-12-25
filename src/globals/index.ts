import type { GlobalConfig } from 'payload'

import { CardPayments } from './CardPayments'
import { Footer } from './Footer'
import { FormSettings } from './FormSettings'
import { CustomerEmails } from './CustomerEmails'
import { Header } from './Header'
import { ShopSettings } from './ShopSettings'
import { WorkingHours } from './WorkingHours'

export const globals: GlobalConfig[] = [
  Header,
  Footer,
  ShopSettings,
  WorkingHours,
  CardPayments,
  FormSettings,
  CustomerEmails,
]
