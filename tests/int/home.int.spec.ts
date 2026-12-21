import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { getPayload } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'

import HomePage from '@/app/(frontend)/page'
import { Cards } from '@/components/Cards'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { Intro } from '@/components/Intro'
import { Testimonials } from '@/components/Testimonials'
import config from '@/payload.config'

const items = [
  { name: 'Ann', quote: 'First quote' },
  { name: 'Bob', quote: 'Second quote' },
]

/** The name on the one testimonial that is not hidden. */
const current = (container: HTMLElement) =>
  container.querySelector('figure:not([aria-hidden="true"]) figcaption')?.textContent

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Home page sections', () => {
  it('empty sections render nothing', () => {
    for (const element of [
      createElement(Intro, { intro: undefined }),
      createElement(Intro, { intro: { headingTop: '', image: null, buttonLabel: 'No link' } }),
      createElement(Cards, { cards: [] }),
      createElement(Cards, { cards: null }),
      createElement(Testimonials, { items: [] }),
    ]) {
      expect(render(element).container.innerHTML).toBe('')
    }
  })

  it('intro without image has no img', () => {
    // A number is what is left when the media cannot be populated.
    const { container } = render(createElement(Intro, { intro: { headingTop: 'Hi', image: 7 } }))

    expect(screen.getByRole('heading', { name: 'Hi' })).toBeTruthy()
    expect(container.querySelector('img[src*="media"]')).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('card without image has no img', () => {
    const { container } = render(createElement(Cards, { cards: [{ title: 'Weddings' }] }))

    expect(screen.getByRole('heading', { name: 'Weddings' })).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('single testimonial has no dots and does not advance', () => {
    vi.useFakeTimers()
    const { container } = render(createElement(Testimonials, { items: items.slice(0, 1) }))

    expect(screen.queryByRole('button')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
    wait(20000)
    expect(current(container)).toBe('Ann')
  })

  it('slider advances after 9000ms and loops', () => {
    vi.useFakeTimers()
    const { container } = render(createElement(Testimonials, { items }))

    wait(8999)
    expect(current(container)).toBe('Ann')
    wait(1)
    expect(current(container)).toBe('Bob')
    wait(9000)
    expect(current(container)).toBe('Ann')
  })

  it('slider pauses on hover and keyboard focus, and dots select a testimonial', () => {
    vi.useFakeTimers()
    const { container } = render(createElement(Testimonials, { items }))
    const slider = container.querySelector('.slider')!
    const second = screen.getByRole('button', { name: 'Show testimonial 2' })
    // jsdom does not track how focus arrived, so say it came from the keyboard.
    second.matches = (selector) => selector === ':focus-visible'

    fireEvent.pointerOver(slider, { pointerType: 'mouse' })
    wait(20000)
    expect(current(container)).toBe('Ann')
    fireEvent.pointerOut(slider, { pointerType: 'mouse' })

    fireEvent.focus(second)
    wait(20000)
    expect(current(container)).toBe('Ann')
    fireEvent.click(second)
    expect(current(container)).toBe('Bob')
    expect(second.getAttribute('aria-current')).toBe('true')
    fireEvent.blur(second)
    wait(9000)
    expect(current(container)).toBe('Ann')
  })

  it('slider keeps going when focus comes from a mouse click', () => {
    vi.useFakeTimers()
    const { container } = render(createElement(Testimonials, { items }))
    const second = screen.getByRole('button', { name: 'Show testimonial 2' })
    second.matches = () => false

    fireEvent.focus(second)
    fireEvent.click(second)
    wait(9000)
    expect(current(container)).toBe('Ann')
  })

  it('slider does not advance by itself when reduced motion is asked for', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    }))
    const { container } = render(createElement(Testimonials, { items }))

    wait(30000)
    expect(current(container)).toBe('Ann')
    fireEvent.click(screen.getByRole('button', { name: 'Show testimonial 2' }))
    expect(current(container)).toBe('Bob')
    wait(30000)
    expect(current(container)).toBe('Bob')
  })

  it('home page with unseeded content renders without crashing', async () => {
    const payload = await getPayload({ config: await config })
    const header = await payload.updateGlobal({
      slug: 'header',
      data: {
        phone: null,
        social: { facebook: null, instagram: null, login: null, school: null },
        menu: [],
      },
    })
    const footer = await payload.updateGlobal({
      slug: 'footer',
      data: { blocks: [], quickLinks: [], email: null, address: null },
    })
    await payload.updateGlobal({
      slug: 'home-page',
      data: {
        intro: {
          headingTop: null,
          headingBottom: null,
          body: null,
          buttonLabel: null,
          buttonHref: null,
          image: null,
        },
        cards: [],
        testimonials: [],
      },
    })

    render(await HomePage())
    expect(screen.getByRole('main').innerHTML).toBe('')

    // The surrounding layout parts cope with the same empty content.
    render(createElement(Header, { data: header }))
    render(createElement(Footer, { data: footer, header }))
    expect(screen.getByRole('contentinfo').textContent).toContain('Copyright')
  })
})
