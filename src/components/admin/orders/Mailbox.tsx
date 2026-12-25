import type { UIFieldServerProps } from 'payload'
import React from 'react'

import { mailbox } from '@/lib/mailbox'

import { MailboxForm } from './MailboxForm'

import './orders.css'

/** Under the owner's address: the account that the site itself sends from. */
export async function Mailbox({ payload }: UIFieldServerProps) {
  const [{ mailAddress }, account] = await Promise.all([
    payload.findGlobal({ slug: 'form-settings' }),
    mailbox(payload),
  ])
  return (
    <section className="order-box" aria-label="The account the site sends from">
      <h3>The account the site sends from</h3>
      {mailAddress ? (
        <p>
          <strong>Emails are sent from {mailAddress}.</strong>
        </p>
      ) : account ? (
        <p>
          Emails are sent from {account.address}, which is in the site&rsquo;s own settings file.
          One added here is used instead.
        </p>
      ) : (
        <p>The site cannot send any emails until you add an account.</p>
      )}
      <MailboxForm connected={Boolean(mailAddress)} />
      <p>
        <strong>With Gmail</strong> you need an app password, not your usual one. Turn on 2-step
        verification for your Google account, then make one on{' '}
        <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
          Google&rsquo;s app passwords page
        </a>
        .
      </p>
      <p>
        <strong>With another provider</strong>, their help pages give the name of the outgoing mail
        server (SMTP). The password is stored encrypted and never shown again.
      </p>
    </section>
  )
}
