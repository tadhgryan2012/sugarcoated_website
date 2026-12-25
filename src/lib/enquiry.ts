import type { TypeKey } from './productTypes'

/** For one question on a form. */
export const mostPhotos = 5

type Answered = { question?: string | null; answer?: string | null }

/** Who sent an enquiry and when they want it, found by the words of the questions. */
export function contactOf(answers: Answered[]) {
  const find = (question: RegExp) =>
    answers.find((a) => a.answer?.trim() && question.test(a.question?.trim() ?? ''))?.answer?.trim()
  const both = [find(/^first name\b/i), find(/^(last|sur) ?name\b/i)].filter(Boolean).join(' ')
  return {
    name: find(/^(your |full |contact |parent'?s?'? )?name\b/i) || both || undefined,
    email: find(/^(your )?e-?mail\b/i)?.toLowerCase(),
    phone: find(/^(your )?(phone|mobile|telephone)\b/i),
    // The day it is needed, before the day of the party it is for.
    wanted: find(/pick ?up|collect/i) || find(/\bdates?\b|time of year/i),
  }
}

/** The type of order a form is about, by its name. */
export function kindOf(form?: string | null): TypeKey | null {
  if (/wedding/i.test(form ?? '')) return 'wedding'
  if (/party/i.test(form ?? '')) return 'party'
  if (/class|workshop|corporate|school/i.test(form ?? '')) return 'private'
  if (/cake/i.test(form ?? '')) return 'cake'
  return null
}
