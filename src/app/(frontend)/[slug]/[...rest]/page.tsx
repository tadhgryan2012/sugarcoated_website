import { notFound } from 'next/navigation'

// Paths with two or more parts have no page yet; this gives their 404 the header and footer.
export default function NestedPath() {
  notFound()
}
