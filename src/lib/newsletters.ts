import { APIError, type Payload, type Where } from 'payload'

import type { Newsletter } from '@/payload-types'

import { replyTo } from './customerEmails'
import { comingEvents } from './events'
import { canEmail, mailbox } from './mailbox'
import { newsletterEmail, seenHere, stopHere } from './newsletterHtml'
import { signed } from './signed'
import { siteAddress } from './stripe'

const problem = (message: string) => new APIError(message, 400, null, true)

/** Email accounts stop, or are taken for spam, when too much is sent at once. */
const perHour = () => Number(process.env.NEWSLETTER_PER_HOUR) || 100

/** Whether other people can open the addresses that would be in the email. */
const online = () => !/^https?:\/\/(localhost|127\.|\[)/.test(siteAddress())

const idsOf = (tags: Newsletter['tags']) =>
  (tags ?? []).map((tag) => (typeof tag === 'object' ? tag.id : tag))

/** Those it is for. Always only people who signed up. Nobody if it is for tags, and none is chosen. */
const audience = ({ audience, tags }: Newsletter): Where => ({
  newsletter: { equals: true },
  email: { exists: true },
  ...(audience === 'tags' && { tags: { in: tags?.length ? idsOf(tags) : [0] } }),
})

async function written(payload: Payload, newsletter: Newsletter) {
  const [events, footer] = await Promise.all([
    comingEvents(payload),
    payload.findGlobal({ slug: 'footer' }),
  ])
  return newsletterEmail(newsletter, { site: siteAddress(), events, address: footer.address })
}

/** The email for one person, with their own way to stop. Nobody in particular for an example. */
async function composer(payload: Payload, newsletter: Newsletter) {
  const { html, text, empty } = await written(payload, newsletter)
  const address = (await mailbox(payload))?.address ?? ''
  const to = (person = 0) => {
    const stop = `?${signed({ person })}`
    const page = `${siteAddress()}/newsletter/stop${stop}`
    // Not in a test or when looking at it in the admin.
    const seen = person
      ? `<img src="${siteAddress()}/api/newsletter/seen?${signed({ newsletter: newsletter.id, reader: person }).replace(/&/g, '&amp;')}" width="1" height="1" alt="">`
      : ''
    return {
      subject: newsletter.title.replace(/[\r\n]+/g, ' '),
      html: html.replaceAll(stopHere, page.replace(/&/g, '&amp;')).replace(seenHere, seen),
      text: text.replaceAll(stopHere, page),
      from: { name: 'Sugarcoated by Lisa', address },
      // The button to unsubscribe that email programs show by themselves.
      headers: {
        'List-Unsubscribe': `<${siteAddress()}/api/newsletter/stop${stop}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }
  }
  return { to, empty }
}

const find = (payload: Payload, id: number) =>
  payload.findByID({ collection: 'newsletters', id, depth: 2 })

export async function newsletterPage(payload: Payload, id: number) {
  return (await composer(payload, await find(payload, id))).to().html
}

/** Sends it to the admin's own address. Gives what to tell them. */
export async function testNewsletter(payload: Payload, id: number) {
  if (!(await canEmail(payload))) {
    throw problem(
      'The site has no email account to send from yet, so nothing can be sent. Add one under Emails, Your email account.',
    )
  }
  const to = await replyTo(payload)
  if (!to) throw problem('First add your email address under Emails, Your email account.')
  const email = (await composer(payload, await find(payload, id))).to()
  try {
    await payload.sendEmail({ ...email, to, subject: `Test: ${email.subject}` })
  } catch (error) {
    payload.logger.error({ err: error }, 'A test newsletter could not be sent')
    throw problem('The email could not be sent. Please check the email account.')
  }
  const unseen = online() ? '' : ' Pictures only show in it once the site is online.'
  return `Sent to ${to}.${unseen}`
}

export async function newsletterStatus(payload: Payload, id: number) {
  const newsletter = await payload.findByID({ collection: 'newsletters', id, depth: 0 })
  const count = (state: string) =>
    payload.count({
      collection: 'newsletter-sends',
      where: { newsletter: { equals: id }, state: { equals: state } },
    })
  const [people, seen, sent, failed] = await Promise.all([
    payload.count({ collection: 'customers', where: audience(newsletter) }),
    payload.count({
      collection: 'newsletter-sends',
      where: { newsletter: { equals: id }, openedAt: { exists: true } },
    }),
    count('sent'),
    count('failed'),
  ])
  return {
    state: newsletter.state,
    sentAt: newsletter.sentAt,
    problem: newsletter.problem,
    audience: newsletter.audience,
    people: people.totalDocs,
    seen: seen.totalDocs,
    sent: sent.totalDocs,
    failed: failed.totalDocs,
    perHour: perHour(),
    // Why it cannot go to everyone yet, if so.
    blocked: !(await canEmail(payload))
      ? 'The site has no email account to send from yet, so it cannot be sent. Add one under Emails, Your email account.'
      : !online()
        ? 'This copy of the site is only on your computer, so nobody could see the pictures or open the links. You can send yourself a test.'
        : null,
  }
}

/** Everyone it went to, with those who opened it first. */
export async function newsletterReaders(payload: Payload, id: number) {
  const { docs } = await payload.find({
    collection: 'newsletter-sends',
    where: { newsletter: { equals: id }, state: { equals: 'sent' } },
    depth: 1,
    sort: 'id',
    pagination: false,
  })
  return docs
    .map(({ customer, openedAt }) => ({
      id: typeof customer === 'object' ? customer?.id : customer,
      // Their details are gone when the customer was deleted.
      name: (typeof customer === 'object' && customer?.name) || 'Someone since deleted',
      openedAt: openedAt ?? null,
    }))
    .sort((a, b) => (b.openedAt ?? '').localeCompare(a.openedAt ?? ''))
}

/** Starts sending it to everyone who signed up. From then on it can no longer be changed. */
export async function startNewsletter(payload: Payload, id: number) {
  const newsletter = await find(payload, id)
  if (newsletter.state !== 'draft') throw problem('This newsletter was already sent.')
  const { blocked, people } = await newsletterStatus(payload, id)
  if (blocked) throw problem(blocked)
  if (!people) {
    throw problem(
      newsletter.audience === 'tags'
        ? 'Nobody with these tags has signed up for the newsletter.'
        : 'Nobody has signed up for the newsletter yet.',
    )
  }
  if ((await composer(payload, newsletter)).empty) {
    throw problem('There is nothing in it yet. Press "Write it" first.')
  }
  await payload.update({
    collection: 'newsletters',
    id,
    data: { state: 'sending', sentAt: new Date().toISOString(), problem: null },
  })
  sendSoon(payload)
}

/** Tries those that could not be reached once more. */
export async function retryNewsletter(payload: Payload, id: number) {
  const newsletter = await payload.findByID({ collection: 'newsletters', id, depth: 0 })
  if (newsletter.state === 'draft') throw problem('This newsletter was not sent yet.')
  await payload.delete({
    collection: 'newsletter-sends',
    where: { newsletter: { equals: id }, state: { equals: 'failed' } },
  })
  await payload.update({
    collection: 'newsletters',
    id,
    data: { state: 'sending', problem: null },
  })
  sendSoon(payload)
}

const sendSoon = (payload: Payload) =>
  void sendNewsletters(payload).catch((error) =>
    payload.logger.error({ err: error }, 'A newsletter could not be sent'),
  )

let busy = false

/**
 * Sends what is waiting, as many as the hour allows. Safe to run any number of times: what is
 * left goes with the next hour, also after the site was stopped halfway.
 */
export async function sendNewsletters(payload: Payload) {
  if (busy) return
  busy = true
  try {
    if (!(await canEmail(payload))) return
    const tried: number[] = []
    for (;;) {
      const { docs } = await payload.find({
        collection: 'newsletters',
        where: { state: { equals: 'sending' }, id: { not_in: tried } },
        sort: 'sentAt',
        limit: 1,
        depth: 2,
      })
      if (!docs.length) return
      tried.push(docs[0].id)
      await sendOne(payload, docs[0])
    }
  } finally {
    busy = false
  }
}

async function sendOne(payload: Payload, newsletter: Newsletter) {
  const { id } = newsletter
  const note = (problem: string | null) =>
    payload.update({ collection: 'newsletters', id, data: { problem } })
  const recent = await payload.count({
    collection: 'newsletter-sends',
    where: { createdAt: { greater_than: new Date(Date.now() - 60 * 60_000).toISOString() } },
  })
  let room = perHour() - recent.totalDocs
  const { to } = await composer(payload, newsletter)
  const [people, sends] = await Promise.all([
    payload.find({
      collection: 'customers',
      where: audience(newsletter),
      sort: 'id',
      depth: 0,
      pagination: false,
    }),
    payload.find({
      collection: 'newsletter-sends',
      where: { newsletter: { equals: id } },
      depth: 0,
      pagination: false,
    }),
  ])
  const done = new Set(sends.docs.map(({ customer }) => customer))
  let refused = 0
  for (const { id: customer } of people.docs) {
    if (done.has(customer)) continue
    if (room < 1) return
    // Sending takes a while: they may have stopped it, or the newsletter may be deleted, by now.
    const [person, still] = await Promise.all([
      payload.findByID({ collection: 'customers', id: customer, depth: 0, disableErrors: true }),
      payload.count({
        collection: 'newsletters',
        where: { id: { equals: id }, state: { equals: 'sending' } },
      }),
    ])
    if (!still.totalDocs) return
    if (!person?.newsletter || !person.email) continue

    // Kept first, so that nobody can get it twice.
    let kept: number
    try {
      const data = { newsletter: id, customer, key: `${id}-${customer}`, state: 'sending' } as const
      kept = (await payload.create({ collection: 'newsletter-sends', data })).id
    } catch {
      continue
    }
    room--
    try {
      await payload.sendEmail({
        ...to(customer),
        to: person.email,
        replyTo: await replyTo(payload),
      })
    } catch (error) {
      payload.logger.error({ err: error }, 'A newsletter could not be sent to someone')
      const { code, responseCode } = error as { code?: string; responseCode?: number }
      if (code !== 'EENVELOPE' || !responseCode || responseCode < 500) {
        // Nothing to do with this person: the account does not work, or wants a rest.
        await payload.delete({ collection: 'newsletter-sends', id: kept })
        await note('The email account did not take it. The site tries again every hour.')
        return
      }
      await payload.update({
        collection: 'newsletter-sends',
        id: kept,
        data: { state: 'failed' },
      })
      // Many in a row is the account saying no, rather than bad addresses.
      if (++refused >= 5) {
        await note('The email account refused several in a row. The site goes on in an hour.')
        return
      }
      continue
    }
    refused = 0
    await payload.update({ collection: 'newsletter-sends', id: kept, data: { state: 'sent' } })
  }
  await payload.update({
    collection: 'newsletters',
    id,
    data: { state: 'sent', problem: null },
  })
}
