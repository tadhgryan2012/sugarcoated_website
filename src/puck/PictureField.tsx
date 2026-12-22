'use client'

import React, { useState } from 'react'

import type { Media } from '@/payload-types'

const chosenName = (file: File) => file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')

async function send(file: File): Promise<Media | null> {
  const form = new FormData()
  form.append('file', file)
  // Read out to people who cannot see the picture; the file's name is a start.
  form.append('_payload', JSON.stringify({ alt: chosenName(file) }))
  const response = await fetch('/api/media', { method: 'POST', body: form })
  return response.ok ? (await response.json()).doc : null
}

/** Buttons for bringing pictures in: from the computer, or ones already on the site. */
function Bring({ many, add }: { many?: boolean; add: (pictures: Media[]) => void }) {
  const [choices, setChoices] = useState<Media[]>()
  const [status, setStatus] = useState('')

  async function upload(files: File[]) {
    setStatus('Uploading…')
    const sent = await Promise.all(files.map(send))
    const made = sent.filter((media) => media !== null)
    if (made.length) add(made)
    setStatus(made.length < files.length ? 'A picture could not be uploaded' : '')
    setChoices(undefined)
  }

  async function choose() {
    const response = await fetch(
      '/api/media?limit=60&depth=0&sort=-createdAt&where[mimeType][like]=image',
    )
    setChoices((await response.json()).docs)
  }

  return (
    <>
      <label className="picture-button">
        {many ? 'Upload pictures' : 'Upload a picture'}
        <input
          type="file"
          accept="image/*"
          hidden
          multiple={many}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) void upload(files)
          }}
        />
      </label>
      <button type="button" className="picture-button" onClick={() => void choose()}>
        Choose from the site
      </button>
      <p role="alert">{status}</p>
      {choices && (
        <div className="picture-choices">
          {choices.map((media) => (
            <button
              key={media.id}
              type="button"
              title={media.alt}
              onClick={() => {
                add([media])
                if (!many) setChoices(undefined)
              }}
            >
              <img src={media.url!} alt={media.alt} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/** A picture already on the site, or one from the computer. */
export function PictureField({
  value,
  onChange,
}: {
  value: Media | null
  onChange: (value: Media | null) => void
}) {
  return (
    <div className="picture-field">
      {value?.url && <img className="picture-now" src={value.url} alt={value.alt} />}
      <Bring add={([media]) => onChange(media)} />
      {value && (
        <button type="button" className="picture-button" onClick={() => onChange(null)}>
          Remove
        </button>
      )}
    </div>
  )
}

type Entry = { image?: Media | null; caption?: string | null; group?: string | null }

/** The pictures of a set: add several at once, and take any of them out. */
export function PicturesField({
  value,
  onChange,
}: {
  value: Entry[] | null
  onChange: (value: Entry[]) => void
}) {
  const entries = value ?? []
  const change = (at: number, to: Partial<Entry>) =>
    onChange(entries.map((entry, i) => (i === at ? { ...entry, ...to } : entry)))

  return (
    <div className="picture-field">
      <Bring many add={(made) => onChange([...entries, ...made.map((image) => ({ image }))])} />
      {entries.map((entry, i) => (
        <div className="picture-entry" key={`${entry.image?.id}-${i}`}>
          {entry.image?.url && <img src={entry.image.url} alt={entry.image.alt} />}
          <button type="button" onClick={() => onChange(entries.filter((_, j) => j !== i))}>
            Remove
          </button>
          <details>
            <summary>Title and tab</summary>
            <label>
              Title, shown when pointed at
              <input
                value={entry.caption ?? ''}
                onChange={(e) => change(i, { caption: e.target.value })}
              />
            </label>
            <label>
              Tab
              <input
                value={entry.group ?? ''}
                onChange={(e) => change(i, { group: e.target.value })}
              />
            </label>
          </details>
        </div>
      ))}
    </div>
  )
}
