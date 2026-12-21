import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'pages',
    where: { slug: { equals: slug }, _status: { equals: 'published' } },
    limit: 1,
  })
  const page = docs[0]
  if (!page) notFound()

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 24 }}>
      <h1>{page.title}</h1>
      {page.sections?.map((s) =>
        s.blockType === 'text' ? (
          <section key={s.id}>
            <h2>{s.heading}</h2>
            <p style={{ whiteSpace: 'pre-line' }}>{s.body}</p>
          </section>
        ) : typeof s.image === 'object' && s.image.url ? (
          <img key={s.id} src={s.image.url} alt={s.image.alt} style={{ maxWidth: '100%' }} />
        ) : null,
      )}
    </main>
  )
}
