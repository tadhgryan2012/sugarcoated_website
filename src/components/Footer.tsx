import React from 'react'

import type { Footer as FooterData, Header as HeaderData } from '@/payload-types'

import { FacebookIcon, InstagramIcon, LocationIcon, MailIcon, PhoneIcon } from './Icons'
import { NewsletterForm } from './NewsletterForm'

export function Footer({ data, header }: { data: FooterData; header: HeaderData }) {
  const blocks = data.blocks ?? []
  const quickLinks = data.quickLinks ?? []
  const filled = Boolean(blocks.length || quickLinks.length || data.email || data.address)
  const { facebook, instagram } = header.social ?? {}
  const copyright = (
    <p className="copyright">Copyright © {new Date().getFullYear()}. Developed by JL Designs</p>
  )

  return (
    <footer className="site-footer">
      {blocks.length > 0 && (
        <div className="footer-blocks">
          {blocks.map((block, i) => (
            <section key={block.id ?? i}>
              {block.heading && <h2>{block.heading}</h2>}
              {block.body && <p>{block.body}</p>}
            </section>
          ))}
        </div>
      )}
      {filled ? (
        <div className="footer-band">
          <div className="quick-links">
            {quickLinks.length > 0 && (
              <>
                <strong>Quick Links</strong>
                <ul>
                  {quickLinks.map((l, i) => (
                    <li key={l.id ?? i}>
                      <a href={l.href}>{l.label}</a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div>
            <NewsletterForm />
            {copyright}
          </div>
          <div className="contacts">
            <ul>
              {header.phone && (
                <li>
                  <PhoneIcon />
                  <a href={`tel:${header.phone.replace(/[^+\d]/g, '')}`}>{header.phone}</a>
                </li>
              )}
              {data.email && (
                <li>
                  <MailIcon />
                  <a href={`mailto:${data.email}`}>{data.email}</a>
                </li>
              )}
              {data.address && (
                <li>
                  <LocationIcon />
                  <span>{data.address}</span>
                </li>
              )}
            </ul>
            <div className="footer-social">
              {facebook && (
                <a href={facebook} aria-label="Facebook">
                  <FacebookIcon />
                </a>
              )}
              {instagram && (
                <a href={instagram} aria-label="Instagram">
                  <InstagramIcon />
                </a>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="footer-band footer-band-empty">{copyright}</div>
      )}
    </footer>
  )
}
