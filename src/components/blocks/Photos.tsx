'use client'

import React, { useEffect, useRef, useState } from 'react'

import { mostPhotos } from '@/lib/enquiry'

type Props = { id: string; name: string; required: boolean; 'aria-describedby'?: string }

/** Lets someone add photos, a few at a time, and take them away again. */
export function Photos(props: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const [full, setFull] = useState(false)

  const show = (files: File[]) => {
    photos.forEach(({ url }) => URL.revokeObjectURL(url))
    setPhotos(files.map((file) => ({ file, url: URL.createObjectURL(file) })))
    setFull(false)
  }
  const keep = (files: File[]) => {
    // The box itself holds them all, so the form sends them like any other answer.
    const all = new DataTransfer()
    files.slice(0, mostPhotos).forEach((file) => all.items.add(file))
    input.current!.files = all.files
    show([...all.files])
    setFull(files.length > mostPhotos)
  }

  useEffect(() => {
    const form = input.current?.form
    const clear = () => setPhotos([])
    form?.addEventListener('reset', clear)
    return () => form?.removeEventListener('reset', clear)
  }, [])

  return (
    <>
      <input
        {...props}
        ref={input}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const added = [...(e.target.files ?? [])]
          const same = (a: File) => (b: File) =>
            a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
          const before = photos.map(({ file }) => file)
          keep([...before, ...added.filter((file) => !before.some(same(file)))])
        }}
      />
      {photos.length > 0 && (
        <ul className="photos">
          {photos.map(({ file, url }) => (
            <li key={url}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={file.name} />
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => keep(photos.filter((p) => p.url !== url).map((p) => p.file))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint" role={full ? 'alert' : undefined}>
        {full
          ? `Only ${mostPhotos} photos can be sent, so the others were left out.`
          : `Up to ${mostPhotos} photos.`}
      </p>
    </>
  )
}

/** Made smaller before it is sent, as a photo from a phone can take minutes to send. */
export async function smaller(file: File): Promise<Blob> {
  try {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 2400 / Math.max(picture.width, picture.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(picture.width * scale)
    canvas.height = Math.round(picture.height * scale)
    const paint = canvas.getContext('2d')!
    // What is see-through would become black.
    paint.fillStyle = '#fff'
    paint.fillRect(0, 0, canvas.width, canvas.height)
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height)
    picture.close()
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.88))
    return made && made.size < file.size ? made : file
  } catch {
    return file
  }
}
