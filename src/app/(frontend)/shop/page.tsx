import { getPayload } from 'payload'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export default async function Shop() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'products', limit: 100 })

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 24 }}>
      <h1>Shop</h1>
      {docs.length === 0 && <p>No products yet. Add one in the admin panel.</p>}
      {docs.map((p) => (
        <form key={p.id} action="/api/checkout" method="post">
          <h2>{p.name}</h2>
          <p>{p.description}</p>
          <p>€{p.price.toFixed(2)}</p>
          <input type="hidden" name="id" value={p.id} />
          <button disabled={p.stock === 0}>{p.stock === 0 ? 'Sold out' : 'Buy now'}</button>
        </form>
      ))}
    </main>
  )
}
