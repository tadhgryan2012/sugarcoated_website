'use client'

import React, { useState } from 'react'

import type { Media } from '@/payload-types'

/** A picture already on the site, or one from the computer. */
export function PictureField({
  value,
  onChange,
}: {
  value: Media | null
  onChange: (value: Media | null) => void
}) {
  const [choices, setChoices] = useState<Media[]>()
  const [status, setStatus] = useState('')

  async function upload(file: File) {
    setStatus('Uploading…')
    const form = new FormData()
    form.append('file', file)
    // Read out to people who cannot see the picture; the file's name is a start.
    const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
    form.append('_payload', JSON.stringify({ alt }))
    const response = await fetch('/api/media', { method: 'POST', body: form })
    if (!response.ok) return setStatus('The picture could not be uploaded')
    onChange((await response.json()).doc)
    setStatus('')
    setChoices(undefined)
  }

  async function choose() {
    const response = await fetch(
      '/api/media?limit=60&depth=0&sort=-createdAt&where[mimeType][like]=image',
    )
    setChoices((await response.json()).docs)
  }

  return (
    <div className="picture-field">
      {value?.url && <img className="picture-now" src={value.url} alt={value.alt} />}
      <label className="picture-button">
        Upload a picture
        <input
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
        />
      </label>
      <button type="button" className="picture-button" onClick={() => void choose()}>
        Choose one already on the site
      </button>
      {value && (
        <button type="button" className="picture-button" onClick={() => onChange(null)}>
          Remove
        </button>
      )}
      <p role="alert">{status}</p>
      {choices && (
        <div className="picture-choices">
          {choices.map((media) => (
            <button
              key={media.id}
              type="button"
              title={media.alt}
              onClick={() => {
                onChange(media)
                setChoices(undefined)
              }}
            >
              <img src={media.url!} alt={media.alt} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
