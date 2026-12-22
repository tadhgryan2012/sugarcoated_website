const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/[\s\u00a0]+/g, ' ').trim() ?? ''

const escape = (text: string) => text.replace(/[&<]/g, (c) => `&#${c.charCodeAt(0)};`)

/** Fails when an element still has words after the parts that were stored were taken out. */
export function nothingLeft(el: Element | null | undefined, where: string, ...known: string[]) {
  const rest = el?.cloneNode(true) as Element | undefined
  rest?.querySelectorAll(['script', 'style', ...known].join()).forEach((node) => node.remove())
  if (words(rest)) throw new Error(`Cannot store "${words(rest)}" (${where})`)
}

/**
 * What is asked with an order, as a list. There is no order form here, but the choices, their
 * prices and the hints tell people what they can get.
 */
export function orderDetails(form: Element | null, where: string) {
  const items = []
  const fields = '.wapf-field-container,.yith-wapo-addon,table.variations tr,.pwgc-field-container'

  for (const field of form?.querySelectorAll(fields) ?? []) {
    // How many are bought, counted by the form itself.
    if (field.id === 'pwgc-quantity-one-per-recipient') continue
    const label = field.querySelector(
      '.wapf-field-label label > span,.wapo-addon-title,th.label,.pwgc-label',
    )
    const hint = field.querySelector(
      '.wapf-field-description,.wapo-addon-description,.pwgc-subtitle:not(:has(#pwgc-message-characters-remaining))',
    )
    const choices = [
      ...field.querySelectorAll(
        'option:not([value=""]):not([value="default"]),.yith-wapo-addon-label',
      ),
    ].map((choice) => words(choice).replace(/,$/, ''))

    if (!label) {
      if (!field.matches('.yith-wapo-addon-type-html_text')) {
        throw new Error(`Cannot store the question "${words(field)}" (${where})`)
      }
      items.push(escape(words(field)))
      continue
    }
    nothingLeft(
      field,
      where,
      '.wapf-field-label,.wapo-addon-title,th.label,.pwgc-label',
      '.wapf-field-description,.wapo-addon-description,.pwgc-subtitle',
      'select,.yith-wapo-addon-label,.reset_variations',
      // The box of a question that has its title above it, with a label such as "Date *".
      '.yith-wapo-addon-type-text .option-container',
    )
    const name = words(label)
    const colon = choices.length && !/[?:]$/.test(name) ? ':' : ''
    // Below a list of choices that is not there.
    const help = words(hint) === 'Please select from the options below.' ? '' : words(hint)
    items.push(
      `<strong>${escape(name)}${colon}</strong>` +
        (choices.length ? ` ${escape(choices.join(', '))}` : '') +
        (help && `<br>${escape(help)}`),
    )
  }
  nothingLeft(
    form,
    where,
    fields,
    '.wapf-product-totals,.quantity,button,.reset_variations_alert,.single_variation',
  )
  if (!items.length) return ''
  return `<h3>Details needed with your order</h3><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
}

/** The description and reviews, which are behind tabs on the live site. */
export function productTabs(root: Element, asked: string, where: string) {
  let html = ''
  for (const tab of root.querySelectorAll('.woocommerce-Tabs-panel')) {
    if (tab.id === 'tab-description') {
      html += tab.innerHTML
    } else if (tab.id === 'tab-additional_information') {
      // The choices once more.
      for (const name of tab.querySelectorAll('th')) {
        if (!asked.includes(`<strong>${escape(words(name))}`)) {
          throw new Error(`Cannot store "${words(name)}" (${where})`)
        }
      }
      nothingLeft(tab, where, 'h2,table')
    } else if (tab.id === 'tab-reviews') {
      const reviews = [...tab.querySelectorAll('li.review')]
      if (reviews.length) {
        html += `<h2>${escape(words(tab.querySelector('.woocommerce-Reviews-title')))}</h2>`
      }
      for (const review of reviews) {
        const [author, ...rest] = ['.meta strong', '.meta em', '.meta > span', '.meta time'].map(
          (part) => escape(words(review.querySelector(part))),
        )
        const stars = escape(words(review.querySelector('.star-rating')))
        html += `<p><strong>${author}</strong> ${rest.filter(Boolean).join(' ')}<br>${stars}</p>`
        html += review.querySelector('.description')?.innerHTML ?? ''
        nothingLeft(review, where, '.meta,.star-rating,.description')
      }
      nothingLeft(
        tab,
        where,
        '.woocommerce-Reviews-title,.woocommerce-noreviews,.woocommerce-verification-required,li.review',
      )
    } else {
      throw new Error(`Cannot store "${words(tab)}" (${where})`)
    }
  }
  return html
}
