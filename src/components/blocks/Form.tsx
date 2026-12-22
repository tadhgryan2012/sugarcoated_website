'use client'

import React, { useId, useState } from 'react'

import type { Form as FormData, FormBlock } from '@/payload-types'

type Question = NonNullable<FormData['fields']>[number]

const choices = (question: Question) =>
  (question.options ?? '')
    .split('\n')
    .map((option) => option.trim())
    .filter(Boolean)

function Answer({ question, id, hint }: { question: Question; id: string; hint?: string }) {
  const type = question.type || 'text'
  const common = { id, required: Boolean(question.required), 'aria-describedby': hint }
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
  return <input type={type} placeholder={placeholder} {...common} />
}

/** Several boxes that answer one question. */
function Answers({ question, id }: { question: Question; id: string }) {
  const [ticked, setTicked] = useState(0)
  const required = Boolean(question.required)

  if (question.type === 'name') {
    return (
      <div className="name">
        {['First Name', 'Last Name'].map((part) => (
          <div key={part}>
            <input id={`${id}-${part}`} type="text" required={required} />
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
        // One tick is enough.
        required={required && !ticked}
        onChange={(e) => setTicked(ticked + (e.target.checked ? 1 : -1))}
      />
      {option}
    </label>
  ))
}

/** Shows the questions only: the inputs have no names and nothing is stored or sent. */
export function Form({ form, width }: FormBlock) {
  const [submitted, setSubmitted] = useState(false)
  const prefix = useId()
  // Only an id if the form was not loaded, and nothing if it has been deleted.
  const { note, fields, submitLabel }: Partial<FormData> =
    typeof form === 'object' ? (form ?? {}) : {}
  const questions = (fields ?? []).filter(
    (question) => question.label && (question.type !== 'checkboxes' || choices(question).length),
  )
  if (!questions.length) return null

  return (
    <form
      className={`block-form${width === 'narrow' ? ' form-narrow' : ''}`}
      onSubmit={(e) => {
        e.preventDefault()
        setSubmitted(true)
      }}
    >
      {note && <p className="hint">{note}</p>}
      {questions.map((question, i) => {
        const id = `${prefix}-${i}`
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
              <Answers question={question} id={id} />
            ) : (
              <Answer question={question} id={id} hint={hint} />
            )}
            {question.help && (
              <p className="hint" id={hint}>
                {question.help}
              </p>
            )}
          </Field>
        )
      })}
      <button type="submit">{submitLabel || 'Submit'}</button>
      <p role="status">{submitted && 'Sorry, this form is not available yet.'}</p>
    </form>
  )
}
