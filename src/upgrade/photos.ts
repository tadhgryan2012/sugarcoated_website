import type { Payload } from 'payload'

export const oldQuestion = 'Link to reference image'

/** A form that could only ask for a link to a picture asks for the pictures themselves. */
export async function askForPhotos(payload: Payload) {
  const { docs } = await payload.find({
    collection: 'forms',
    where: { 'fields.label': { equals: oldQuestion } },
    depth: 0,
    pagination: false,
  })
  for (const { id, title, fields } of docs) {
    const changed = fields!.map((field) =>
      field.label === oldQuestion && field.type === 'text'
        ? {
            ...field,
            label: 'Photos for reference',
            type: 'photos' as const,
            required: false,
            placeholder: null,
            help: 'Anything that shows what you have in mind',
          }
        : field,
    )
    await payload.update({ collection: 'forms', id, data: { fields: changed } })
    console.log(`"${title}" asks for photos now, instead of a link to one`)
  }
}
