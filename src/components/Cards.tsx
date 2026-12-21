import Image from 'next/image'
import React from 'react'

import type { HomePage } from '@/payload-types'

export function Cards({ cards }: { cards: HomePage['cards'] }) {
  if (!cards?.length) return null

  return (
    <section className="cards">
      {cards.map((card, i) => {
        const image = typeof card.image === 'object' && card.image?.url ? card.image : null
        return (
          <article className="card" key={card.id ?? i}>
            {image && (
              <div className="card-photo">
                <Image
                  src={image.url!}
                  alt={image.alt}
                  fill
                  sizes="(max-width: 767px) 100vw, 340px"
                />
              </div>
            )}
            <div className="card-body">
              <h2>{card.title}</h2>
              {card.text && <p>{card.text}</p>}
              {card.href && (
                <a className="button" href={card.href}>
                  Learn more
                </a>
              )}
            </div>
          </article>
        )
      })}
    </section>
  )
}
