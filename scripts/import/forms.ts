/** What a form asks, without the page it sits on. */
export type SharedForm = { title: string; note?: string; fields: unknown[]; submitLabel?: string }

type Forms = Record<string, SharedForm>

const asks = ({ note, fields, submitLabel }: Partial<SharedForm>) =>
  JSON.stringify({ note, fields, submitLabel })

/**
 * A copy of an imported page or post in which each form is a link, plus the forms that are new.
 * Blocks that ask the same share one form; a form the page already had is kept first.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function shareForms(data: any, slug: string, existing: Forms, previous: string[] = []) {
  const added: Forms = {}

  const keyFor = (form: SharedForm) => {
    const all = { ...existing, ...added }
    const found = [...previous, ...Object.keys(all)].find(
      (key) => all[key] && asks(all[key]) === asks(form),
    )
    if (found) return found
    const base = slug.replaceAll('/', '--')
    let key = base
    for (let n = 2; all[key]; n++) key = `${base}-${n}`
    added[key] = form
    return key
  }

  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk)
    if (value === null || typeof value !== 'object') return value
    if ('blockType' in value && value.blockType === 'form' && 'fields' in value) {
      const { blockType, note, fields, submitLabel, ...placement } = value as Record<
        string,
        unknown
      >
      const form = { title: data.title, note, fields, submitLabel } as SharedForm
      // Through JSON, so that what is not set is left out.
      const key = keyFor(JSON.parse(JSON.stringify(form)))
      return { blockType, form: { formKey: key }, ...placement }
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]))
  }

  return { data: walk(data) as typeof data, added }
}
