'use client'

import type { DefaultCellComponentProps } from 'payload'
import React from 'react'

import { euro } from '@/lib/orders'

/** A price in a list, or nothing. */
export const PriceCell = ({ cellData }: DefaultCellComponentProps) => (
  <span>{typeof cellData === 'number' ? euro(cellData) : ''}</span>
)

/** A tick box in a list: yes, or nothing. */
export const YesCell = ({ cellData }: DefaultCellComponentProps) => (
  <span>{cellData ? 'Yes' : ''}</span>
)
