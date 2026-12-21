import { getPayload } from 'payload'
import React from 'react'

import { Cards } from '@/components/Cards'
import { Intro } from '@/components/Intro'
import { Testimonials } from '@/components/Testimonials'
import config from '@/payload.config'

export default async function Home() {
  const payload = await getPayload({ config })
  const home = await payload.findGlobal({ slug: 'home-page' })

  return (
    <main>
      <Intro intro={home.intro} />
      <Cards cards={home.cards} />
      <Testimonials items={home.testimonials ?? []} />
    </main>
  )
}
