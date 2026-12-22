import { blocks } from '../blocks'

/*
 * What may be put where. Every place lists what it takes, so that nothing can be dragged
 * somewhere it does not belong.
 */
export const inPage = ['row']
export const inRows = ['column']
export const inColumns = blocks.map((block) => block.slug)
export const inCarousels = ['slide']
export const inSlides = ['richText', 'heading', 'image', 'gallery', 'features', 'button']
