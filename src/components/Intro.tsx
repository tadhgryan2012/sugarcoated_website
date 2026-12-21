import Image from 'next/image'
import React from 'react'

import type { HomePage } from '@/payload-types'

import { Reveal } from './Reveal'

export function Intro({ intro }: { intro: HomePage['intro'] }) {
  const { headingTop, headingBottom, body, buttonLabel, buttonHref } = intro ?? {}
  // A bare id means the file could not be loaded from Media.
  const image = typeof intro?.image === 'object' && intro.image?.url ? intro.image : null
  const heading = Boolean(headingTop || headingBottom)
  const button = Boolean(buttonLabel && buttonHref)
  if (!heading && !body && !button && !image) return null

  return (
    <section className="intro">
      <div className="intro-inner">
        {(heading || body || button) && (
          <Reveal from="left" className="intro-text">
            {heading && (
              <h1>
                {headingTop && <span>{headingTop}</span>}{' '}
                {headingBottom && <span>{headingBottom}</span>}
              </h1>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="ornament" src="/icon.png" alt="" width={105} height={19} />
            {body && <p>{body}</p>}
            {button && (
              <a className="button" href={buttonHref!}>
                {buttonLabel}
              </a>
            )}
          </Reveal>
        )}
        {image && (
          <Reveal from="right" className="intro-image">
            <Image
              src={image.url!}
              alt={image.alt}
              width={image.width ?? 481}
              height={image.height ?? 530}
              sizes="(max-width: 767px) 100vw, 481px"
              loading="eager"
            />
          </Reveal>
        )}
      </div>
    </section>
  )
}
