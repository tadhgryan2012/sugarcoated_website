'use client'

import React, { useId, useState } from 'react'

import type { Form as FormDoc, FormBlock } from '@/payload-types'

import { Photos, smaller } from './Photos'

type Question = NonNullable<FormDoc['fields']>[number]

const choices = (question: Question) =>
  (question.options ?? '')
    .split('\n')
    .map((option) => option.trim())
    .filter(Boolean)

type Asked = { question: Question; id: string; name: string; hint?: string }

function Answer({ question, id, name, hint }: Asked) {
  const type = question.type || 'text'
  const common = { id, name, required: Boolean(question.required), 'aria-describedby': hint }
  const placeholder = question.placeholder || undefined

  if (type === 'textarea') return <textarea rows={5} placeholder={placeholder} {...common} />

  if (type === 'select') {
    const options = choices(question)
    return (
      <select {...common} required={common.required && options.length > 0}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option, i) => (
          <option key={i}>{option}</option>
        ))}
      </select>
    )
  }

  if (type === 'checkbox') {
    return <input type="checkbox" defaultChecked={Boolean(question.ticked)} {...common} />
  }
  if (type === 'photos') return <Photos {...common} />
  return <input type={type} placeholder={placeholder} {...common} />
}

/** Several boxes that answer one question. */
function Answers({ question, id, name }: Asked) {
  const [ticked, setTicked] = useState(0)
  const required = Boolean(question.required)

  if (question.type === 'name') {
    return (
      <div className="name">
        {['First Name', 'Last Name'].map((part) => (
          <div key={part}>
            <input id={`${id}-${part}`} name={name} type="text" required={required} />
            <label className="hint" htmlFor={`${id}-${part}`}>
              {part}
            </label>
          </div>
        ))}
      </div>
    )
  }

  return choices(question).map((option, i) => (
    <label className="choice" key={i}>
      <input
        type="checkbox"
        name={name}
        value={option}
        // One tick is enough.
        required={required && !ticked}
        onChange={(e) => setTicked(ticked + (e.target.checked ? 1 : -1))}
      />
      {option}
    </label>
  ))
}

type Sent = { state: 'no' | 'sending' | 'sent' | 'failed'; why?: string }

export function Form({ form, width }: FormBlock) {
  const [sent, setSent] = useState<Sent>({ state: 'no' })
  const prefix = useId()
  // Only an id if the form was not loaded, and nothing if it has been deleted.
  const { id, note, fields, submitLabel }: Partial<FormDoc> =
    typeof form === 'object' ? (form ?? {}) : {}
  const questions = (fields ?? []).filter(
    (question) => question.label && (question.type !== 'checkboxes' || choices(question).length),
  )
  if (!questions.length) return null

  return (
    <form
      className={`block-form${width === 'narrow' ? ' form-narrow' : ''}`}
      onSubmit={async (e) => {
        e.preventDefault()
        const target = e.currentTarget
        const given = new FormData(target)
        const photos: [string, File][] = []
        const answers = Object.fromEntries(
          (fields ?? []).flatMap((question, i) => {
            const all = given.getAll(`q${i}`)
            if (question.type === 'photos') {
              // An empty box still gives one file, with nothing in it.
              const files = all.filter((file) => file instanceof File && file.size) as File[]
              photos.push(...files.map((file): [string, File] => [`photo-${i}`, file]))
              return []
            }
            return [[i, ['name', 'checkboxes'].includes(question.type ?? '') ? all : all[0]]]
          }),
        )
        setSent({ state: 'sending' })
        try {
          const body = new FormData()
          const entry = { form: id, answers, website: given.get('website') }
          body.set('entry', JSON.stringify(entry))
          for (const [name, file] of photos) body.append(name, await smaller(file), file.name)
          const response = await fetch('/api/form-entry', { method: 'POST', body })
          const answer = await response.json()
          if (!response.ok) return setSent({ state: 'failed', why: answer.error })
          target.reset()
          setSent({ state: 'sent' })
        } catch {
          setSent({ state: 'failed' })
        }
      }}
    >
      {note && <p className="hint">{note}</p>}
      {questions.map((question, i) => {
        const id = `${prefix}-${i}`
        // Answers are sent by the question's place on the whole form.
        const name = `q${fields!.indexOf(question)}`
        const group = question.type === 'name' || question.type === 'checkboxes'
        const Field = group ? 'fieldset' : 'div'
        const Label = group ? 'legend' : 'label'
        const hint = question.help ? `${id}-hint` : undefined
        return (
          <Field
            key={question.id ?? i}
            className={`field field-${question.type || 'text'} field-${question.width || 'full'}`}
            aria-describedby={group ? hint : undefined}
          >
            <Label {...(!group && { htmlFor: id })}>
              {question.label}
              {question.required && <span aria-hidden="true"> *</span>}
            </Label>
            {group ? (
              <Answers question={question} id={id} name={name} />
            ) : (
              <Answer question={question} id={id} name={name} hint={hint} />
            )}
            {question.help && (
              <p className="hint" id={hint}>
                {question.help}
              </p>
            )}
          </Field>
        )
      })}
      {/* For programs that fill in every box. People never see it. */}
      <input className="not-for-people" name="website" tabIndex={-1} autoComplete="off" />
      <button type="submit" disabled={sent.state === 'sending'}>
        {sent.state === 'sending' ? 'Sending…' : submitLabel || 'Submit'}
      </button>
      <p role="status">
        {sent.state === 'sent' && 'Thank you, your message has been sent.'}
        {sent.state === 'failed' &&
          (sent.why || 'That could not be sent. Please check your connection and try again.')}
      </p>
    </form>
  )
}
