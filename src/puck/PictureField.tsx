'use client'

import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import ReactCrop, { type Crop } from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'

import { parseCrop } from '@/lib/crop'
import { useKind } from './kind'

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
export function Bring({
  many,
  files: documents,
  add,
}: {
  many?: boolean
  files?: boolean
  add: (pictures: Media[]) => void
}) {
  const [choices, setChoices] = useState<Media[]>()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)

  async function upload(files: File[]) {
    setStatus('Uploading…')
    // One after another, so that a great many do not all arrive at once.
    const made: Media[] = []
    for (const [i, file] of files.entries()) {
      setStatus(`Uploading ${i + 1} of ${files.length}…`)
      const media = await send(file)
      if (media) made.push(media)
    }
    if (made.length) add(made)
    setStatus(made.length < files.length ? 'A picture could not be uploaded' : '')
    setChoices(undefined)
  }

  async function choose(next = 1) {
    const response = await fetch(
      `/api/media?limit=60&page=${next}&depth=0&sort=-createdAt` +
        `&where[mimeType][${documents ? 'not_like' : 'like'}]=image`,
    )
    const found = await response.json()
    setChoices((before) => (next === 1 ? found.docs : [...(before ?? []), ...found.docs]))
    setPage(next)
    setMore(found.hasNextPage)
  }

  return (
    <>
      <label className="picture-button">
        {documents ? 'Upload a file' : many ? 'Upload pictures' : 'Upload a picture'}
        <input
          type="file"
          accept={documents ? '.pdf,.doc,.docx,.xls,.xlsx,.txt' : 'image/*'}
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
              {documents ? media.filename : <img src={media.url!} alt={media.alt} loading="lazy" />}
            </button>
          ))}
          {more && (
            <button type="button" className="picture-more" onClick={() => void choose(page + 1)}>
              Show more
            </button>
          )}
        </div>
      )}
    </>
  )
}

/** A file for a button to open, such as a brochure. */
export function FileField({
  value,
  onChange,
}: {
  value: Media | null
  onChange: (value: Media | null) => void
}) {
  return (
    <div className="picture-field">
      <strong>Or a file to open, used instead of the link</strong>
      <small>Anyone can see every uploaded file. Never add one that is sold or members-only.</small>
      {value?.filename && <span>{value.filename}</span>}
      <Bring files add={([media]) => onChange(media)} />
      {value && (
        <button type="button" className="picture-button" onClick={() => onChange(null)}>
          Remove the file
        </button>
      )}
    </div>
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

const whole: Crop = { unit: '%', x: 0, y: 0, width: 100, height: 100 }

const toBox = (value?: string | null): Crop => {
  const sides = parseCrop(value)
  if (!sides) return whole
  const [top, right, bottom, left] = sides.map((side) => side * 100)
  return { unit: '%', x: left, y: top, width: 100 - left - right, height: 100 - top - bottom }
}

const fromBox = ({ x, y, width, height }: Crop) => {
  const sides = [y, 100 - x - width, 100 - y - height, x].map((side) =>
    Math.max(0, Math.round(side * 10) / 10),
  )
  // A click without a drag leaves nothing chosen, which means the whole picture.
  return width && height && sides.some(Boolean) ? sides.join(',') : ''
}

/** Drag the sides in, as in the media library. The picture itself is kept whole. */
export function CropButton({
  media,
  value,
  onChange,
}: {
  media: Media
  value?: string | null
  onChange: (value: string) => void
}) {
  const [box, setBox] = useState<Crop>()
  const close = () => setBox(undefined)
  const ratio = (media.width || 800) / (media.height || 600)

  return (
    <>
      <button type="button" className="picture-button" onClick={() => setBox(toBox(value))}>
        Crop
      </button>
      {box &&
        createPortal(
          <dialog
            className="chooser crop"
            aria-label="Crop the picture"
            ref={(dialog) => {
              if (dialog && !dialog.open) dialog.showModal()
            }}
            onClose={close}
          >
            <header>
              <h2>Drag the sides in to crop</h2>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </header>
            <div className="crop-area">
              <ReactCrop crop={box} onChange={(_, percent) => setBox(percent)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={media.url!}
                  alt={media.alt}
                  // As large as fits, however small the picture is, and before it has loaded too.
                  style={{ width: `min(640px, 80vw, ${58 * ratio}vh)`, aspectRatio: ratio }}
                />
              </ReactCrop>
            </div>
            <footer>
              <button type="button" onClick={() => setBox(whole)}>
                Whole picture
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(fromBox(box))
                  close()
                }}
              >
                Done
              </button>
            </footer>
          </dialog>,
          document.body,
        )}
    </>
  )
}

type Entry = {
  image?: Media | null
  crop?: string | null
  caption?: string | null
  group?: string | null
  href?: string | null
}

/** The pictures of a set: add several at once, and take any of them out. */
export function PicturesField({
  value,
  onChange,
}: {
  value: Entry[] | null
  onChange: (value: Entry[]) => void
}) {
  const entries = value ?? []
  const letter = useKind() === 'newsletter'
  const change = (at: number, to: Partial<Entry>) =>
    onChange(entries.map((entry, i) => (i === at ? { ...entry, ...to } : entry)))

  return (
    <div className="picture-field">
      <Bring many add={(made) => onChange([...entries, ...made.map((image) => ({ image }))])} />
      {entries.map((entry, i) => (
        <div className="picture-entry" key={`${entry.image?.id}-${i}`}>
          {entry.image?.url && <img src={entry.image.url} alt={entry.image.alt} />}
          {entry.image?.url && (
            <CropButton
              media={entry.image}
              value={entry.crop}
              onChange={(crop) => change(i, { crop })}
            />
          )}
          <button type="button" onClick={() => onChange(entries.filter((_, j) => j !== i))}>
            Remove
          </button>
          <details>
            <summary>{letter ? 'Link and title' : 'Link, title and tab'}</summary>
            <label>
              Where a click goes, e.g. /contact/
              <input
                value={entry.href ?? ''}
                onChange={(e) => change(i, { href: e.target.value })}
              />
            </label>
            <label>
              {letter ? 'Title, shown under it' : 'Title, shown when pointed at'}
              <input
                value={entry.caption ?? ''}
                onChange={(e) => change(i, { caption: e.target.value })}
              />
            </label>
            {!letter && (
              <label>
                Tab
                <input
                  value={entry.group ?? ''}
                  onChange={(e) => change(i, { group: e.target.value })}
                />
              </label>
            )}
          </details>
        </div>
      ))}
    </div>
  )
}
