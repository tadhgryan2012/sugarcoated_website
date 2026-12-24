import { describe, expect, it } from 'vitest'

import { balanceDay, euro, groups, sums, todayInIreland } from '@/lib/orders'
import { withoutDeposits } from '@/upgrade/orders'

const order = (more: object = {}) =>
  ({ kind: 'cake', price: 125, progress: 'agreed', ...more }) as any
const paid = (...amounts: number[]) => amounts.map((amount) => ({ amount }))

describe('What an order costs', () => {
  it('adds extras, and asks the usual deposit first', () => {
    const cake = order({ extras: [{ price: 0.1 }, { price: 0.2 }, { price: null }] })
    expect(sums(cake, [])).toMatchObject({
      total: 125.3,
      deposit: 25,
      depositLeft: 25,
      state: 'deposit',
    })
    expect(sums(cake, paid(25))).toMatchObject({ owed: 100.3, depositLeft: 0, state: 'owed' })
    expect(sums(cake, paid(25, 100.3))).toMatchObject({ owed: 0, over: 0, state: 'paid' })
  })

  it('takes a typed deposit, none at all, and never more than the total', () => {
    expect(sums(order({ deposit: 40 }), []).deposit).toBe(40)
    expect(sums(order({ deposit: 0 }), []).state).toBe('owed')
    expect(sums(order({ kind: 'wedding', price: 60 }), []).deposit).toBe(60)
  })

  it('can ask a deposit before the price is agreed', () => {
    const party = order({ kind: 'party', price: null })
    expect(sums(party, [])).toMatchObject({ total: null, depositLeft: 50, state: 'deposit' })
    expect(sums(party, paid(50))).toMatchObject({ owed: 0, over: 0, state: 'unpriced' })
  })

  it('counts money returned, money too much, and a tick for fully paid', () => {
    expect(sums(order(), paid(125, -25))).toMatchObject({ paid: 100, owed: 25 })
    expect(sums(order(), paid(125, 125))).toMatchObject({ over: 125, state: 'over' })
    expect(sums(order({ settled: true }), paid(100))).toMatchObject({ owed: 0, state: 'paid' })
    expect(sums(order({ settled: true }), [])).toMatchObject({ depositLeft: 0, state: 'paid' })
    expect(sums(order({ progress: 'cancelled' }), paid(25))).toMatchObject({
      owed: 0,
      state: 'cancelled',
    })
  })

  it('shows amounts plainly', () => {
    expect([euro(25), euro(8.5), euro(-10)]).toEqual(['€25', '€8.50', '-€10'])
  })
})

describe('When things are due', () => {
  it('balances are due two weeks before a wedding, otherwise on the day', () => {
    const dueDate = '2027-03-05T12:00:00.000Z'
    expect(balanceDay({ kind: 'wedding', dueDate })).toBe('2027-02-19')
    expect(balanceDay({ kind: 'cake', dueDate })).toBe('2027-03-05')
    expect(balanceDay({ kind: 'cake', dueDate, balanceDate: '2027-03-01T12:00:00.000Z' })).toBe(
      '2027-03-01',
    )
    expect(balanceDay({ kind: 'cake' })).toBeNull()
  })

  it("knows Ireland's day after midnight in summer", () => {
    expect(todayInIreland(new Date('2027-06-30T23:30:00Z'))).toBe('2027-07-01')
  })

  it('puts each order in one group', () => {
    const line = (id: string, due: string | null, more: object = {}, given = paid(125)) => {
      const made = order({ id, dueDate: due && `${due}T12:00:00.000Z`, ...more })
      return { order: made, sums: sums(made, given) }
    }
    const found = groups(
      [
        line('later', '2027-03-18'),
        line('week', '2027-03-17', {}, []),
        line('today', '2027-03-10'),
        line('late', '2027-03-09'),
        line('waiting', '2027-03-18', {}, []),
        line('undated', null),
        line('owing', '2027-03-01', { progress: 'finished' }, paid(25)),
        line('done', '2027-03-01', { progress: 'finished' }),
        line('cancelled', '2027-03-10', { progress: 'cancelled' }),
      ],
      '2027-03-10',
    )
    for (const [name, lines] of Object.entries(found)) {
      expect(lines.map(({ order }) => order.id)).toEqual([name])
    }
  })
})

describe('Deposits anyone could open in the shop', () => {
  it('goes from pages, with a row that held nothing else', () => {
    const button = (href: string) => ({ blockType: 'button', href })
    const row = (...blocks: object[]) => ({ columns: [{ blocks }] })
    const gallery = { blockType: 'gallery', columns: '3' }
    const deposit = button('/product/party-deposit-link/')
    const other = button('/product/custom-cake-toppers/')
    expect(withoutDeposits([row(deposit), row(other, deposit), row(gallery), row()])).toEqual([
      row(other),
      row(gallery),
      row(),
    ])
  })
})
