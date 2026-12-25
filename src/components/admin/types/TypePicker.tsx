'use client'

import {
  FieldDescription,
  FieldLabel,
  SelectInput,
  useDocumentInfo,
  useField,
  useForm,
} from '@payloadcms/ui'
import React, { useEffect, useRef, useState } from 'react'

import { orderStart } from '@/lib/productTypes'
import type { ProductType } from '@/payload-types'

type Props = { path: string; for: 'products' | 'orders'; none?: string; description?: string }

/** Chooses the type of a product or an order. A new one starts with what is usual for it. */
export function TypePicker({ path, for: what, none, description }: Props) {
  const { value, setValue, showError, errorMessage } = useField<number | null>({ path })
  const { dispatchFields } = useForm()
  const { id } = useDocumentInfo()
  const [types, setTypes] = useState<ProductType[]>([])
  const asked = useRef(false)

  const pick = (type: ProductType | null) => {
    setValue(type?.id ?? null)
    const fill = (values: object) =>
      Object.entries(values).forEach(([path, value]) =>
        dispatchFields({ type: 'UPDATE', path, value: value ?? null }),
      )
    if (what === 'orders') {
      if (!id) fill(orderStart(type))
      return
    }
    if (!type) return
    fill({ rules: { gets: type.gets, uses: type.uses ?? [] } })
    if (id) return
    fill({
      ordering: type.ordering ?? 'website',
      booking: type.booking ?? 'website',
      ways: type.ways?.length ? type.ways : ['collect'],
      delivery: type.ways?.includes('deliver') ? type.delivery : null,
      deposit: type.deposit,
      notice: type.notice,
    })
  }

  useEffect(() => {
    if (asked.current) return
    asked.current = true
    fetch('/api/product-types?depth=0&limit=200&sort=position')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(({ docs }: { docs: ProductType[] }) => {
        setTypes(docs)
        // From "New" while looking at one type.
        const wanted = Number(new URLSearchParams(window.location.search).get('type'))
        const chosen = docs.find((type) => type.id === (wanted || value))
        if (!id && chosen) pick(chosen)
      })
      .catch(() => {})
    // Only once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="field-type">
      <FieldLabel label={what === 'orders' ? 'Type' : 'What type is it?'} path={path} />
      <SelectInput
        path={path}
        name={path}
        value={value ? String(value) : ''}
        isClearable={Boolean(none)}
        placeholder={none ?? 'Choose a type'}
        showError={showError}
        options={types
          .filter((type) => !type.retired || type.id === value)
          .map((type) => ({ label: type.name, value: String(type.id) }))}
        onChange={(option) => {
          const chosen = (Array.isArray(option) ? option[0] : option)?.value
          pick(types.find((type) => type.id === Number(chosen)) ?? null)
        }}
      />
      {showError && <p className="type-error">{errorMessage}</p>}
      {description && <FieldDescription description={description} path={path} />}
    </div>
  )
}
