import React from 'react'

const Icon = ({
  children,
  viewBox = '0 0 24 24',
}: {
  children: React.ReactNode
  viewBox?: string
}) => (
  <svg viewBox={viewBox} width="1em" height="1em" fill="currentColor" aria-hidden="true">
    {children}
  </svg>
)

export const FacebookIcon = () => (
  <Icon>
    <path d="M12 1a11 11 0 0 0-1.7 21.9v-7.7H7.5V12h2.8V9.6c0-2.8 1.7-4.3 4.2-4.3 1.2 0 2.4.2 2.4.2v2.7h-1.4c-1.3 0-1.8.8-1.8 1.7V12h3l-.5 3.2h-2.5v7.7A11 11 0 0 0 12 1Z" />
  </Icon>
)

export const InstagramIcon = () => (
  <Icon>
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.5" />
    </g>
    <circle cx="17.5" cy="6.5" r="1.4" />
  </Icon>
)

export const BasketIcon = () => (
  <Icon>
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      d="M3 9h18l-2 11H5L3 9Zm5 0 3-6m5 6-3-6"
    />
  </Icon>
)

export const UserIcon = () => (
  <Icon>
    <circle cx="12" cy="7" r="5.5" />
    <path d="M2 21c0-4.4 3.1-7.5 6.5-7.5 1 0 1.8.7 3.5.7s2.5-.7 3.5-.7c3.4 0 6.5 3.1 6.5 7.5 0 1-.8 2-2 2H4c-1.2 0-2-1-2-2Z" />
  </Icon>
)

export const CakeIcon = () => (
  <Icon>
    <path d="M5.5 4 7 1.5 8.5 4a1.5 1.5 0 1 1-3 0Zm5 0L12 1.5 13.5 4a1.5 1.5 0 1 1-3 0Zm5 0L17 1.5 18.5 4a1.5 1.5 0 1 1-3 0ZM6 7h2v4h3V7h2v4h3V7h2v4h1a3 3 0 0 1 3 3v2c-1.5 0-1.8-1.5-3.7-1.500S16.2 16 14.7 16 13 14.5 11 14.5 9.2 16 7.3 16 5 14.5 3.7 14.5 3 16 2 16v-2a3 3 0 0 1 3-3h1ZM2 18c1.8 0 1.8-1.5 3.3-1.500S7.3 18 9 18s1.5-1.5 3-1.5 1.5 1.5 3 1.5 2-1.5 3.7-1.500S20.5 18 22 18v5H2Z" />
  </Icon>
)

export const PhoneIcon = () => (
  <Icon>
    <path d="m6.5 1.5 3 6.5-2.5 2c1.5 3.2 3.8 5.5 7 7l2-2.5 6.5 3-1.2 4.600c-.2.8-.9 1.4-1.8 1.400C9.6 23 1 14.4 1 4.500c0-.9.6-1.6 1.4-1.800Z" />
  </Icon>
)

export const MailIcon = () => (
  <Icon>
    <path d="M7 3h13a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2h-2V9a2 2 0 0 0-2-2H7Zm12 5h2V5h-2ZM1 10a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v.500l-8 5-8-5Zm0 2.8 8 5 8-5V20a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z" />
  </Icon>
)

export const LocationIcon = () => (
  <Icon viewBox="1.5 1.5 21 21">
    <path d="M22.5 1.5 13 22.500h-1.500V12.500H1.500V11Z" />
  </Icon>
)

export const CaretIcon = () => (
  <Icon>
    <path d="M4 8h16l-8 9Z" />
  </Icon>
)

export const MenuIcon = () => (
  <Icon>
    <path d="M3 4.500h18v3H3Zm0 6h18v3H3Zm0 6h18v3H3Z" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="m6 3.5 6 6 6-6L20.5 6l-6 6 6 6-2.5 2.5-6-6-6 6L3.5 18l6-6-6-6Z" />
  </Icon>
)
