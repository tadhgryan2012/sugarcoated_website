import React from 'react'

import type { FaqBlock } from '@/payload-types'

import { loaded, Picture } from './Picture'

export function Faq({ items }: FaqBlock) {
  const questions = (items ?? []).filter((item) => item.question)
  if (!questions.length) return null

  return (
    <div className="block-faq">
      {questions.map((item, i) => (
        <details key={item.id ?? i}>
          <summary>{item.question}</summary>
          {item.answer && <p>{item.answer}</p>}
          {(item.images ?? []).map(({ image, id }, n) => {
            const media = loaded(image)
            return (
              media && (
                <Picture key={id ?? n} media={media} sizes="(max-width: 767px) 100vw, 800px" />
              )
            )
          })}
        </details>
      ))}
    </div>
  )
}
