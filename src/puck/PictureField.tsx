'use client'

import React, { useState } from 'react'
import { createPortal } from 'react-dom'

import { Picture } from '@/components/blocks/Picture'
import { mostCrop, shownRatio } from '@/lib/crop'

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
      `/api/media?limit=60&page=${next}&depth=0&sort=-createdAt&where[mimeType][like]=image`,
    )
    const found = await response.json()
    setChoices((before) => (next === 1 ? found.docs : [...(before ?? []), ...found.docs]))
    setPage(next)
    setMore(found.hasNextPage)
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

/** Trim a little off any side. The picture itself is kept whole. */
export function CropButton({
  media,
  value,
  onChange,
}: {
  media: Media
  value?: string | null
  onChange: (value: string) => void
}) {
  const [sides, setSides] = useState<number[]>()
  const open = () => {
    const now = value?.split(',').map(Number)
    setSides(now?.length === 4 ? now : [0, 0, 0, 0])
  }
  const done = (to: number[]) => {
    onChange(to.some(Boolean) ? to.join(',') : '')
    setSides(undefined)
  }

  return (
    <>
      <button type="button" className="picture-button" onClick={open}>
        Crop
      </button>
      {sides &&
        createPortal(
          <dialog
            className="chooser crop"
            aria-label="Crop the picture"
            ref={(dialog) => {
              if (dialog && !dialog.open) dialog.showModal()
            }}
            onClose={() => setSides(undefined)}
          >
            <header>
              <h2>Crop the picture</h2>
              <button type="button" onClick={() => setSides(undefined)}>
                Cancel
              </button>
            </header>
            <div
              className="crop-preview"
              style={{
                width: `min(100%, ${45 * shownRatio(media.width || 800, media.height || 600, sides.join(','))}vh)`,
              }}
            >
              <Picture media={media} crop={sides.join(',')} sizes="600px" />
            </div>
            {['top', 'right', 'bottom', 'left'].map((side, i) => (
              <label key={side}>
                Trim the {side}
                <input
                  type="range"
                  min={0}
                  max={mostCrop}
                  value={sides[i]}
                  onChange={(e) =>
                    setSides(sides.map((now, j) => (j === i ? Number(e.target.value) : now)))
                  }
                />
              </label>
            ))}
            <footer>
              <button type="button" onClick={() => done([0, 0, 0, 0])}>
                Whole picture
              </button>
              <button type="button" onClick={() => done(sides)}>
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
