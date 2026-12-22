import { afterEach, describe, expect, it, vi } from 'vitest'

import { shareForms } from '../../scripts/import/forms'
import { convertDocument, type ImageRequest } from '../../scripts/import/convert'
import { liveAddress } from '../../scripts/import/fetch'
import { claimName } from '../../scripts/import/pictures'
import { localHref } from '../../scripts/import/richText'
import { parseStyles } from '../../scripts/import/styles'

const widget = (type: string, inner: string, id = 'w1', cls = '') =>
  `<div class="elementor-element elementor-element-${id} ${cls}" data-id="${id}"
    data-element_type="widget" data-widget_type="${type}.default"
    ><div class="elementor-widget-container">${inner}</div></div>`

const column = (inner: string, { id = 'c1', size = 100, cls = '' } = {}) =>
  `<div class="elementor-column elementor-col-${size} elementor-element elementor-element-${id} ${cls}"
    data-id="${id}" data-element_type="column"><div class="elementor-widget-wrap">${inner}</div></div>`

const section = (inner: string, id = 's1', attributes = '') =>
  `<section class="elementor-section elementor-element elementor-element-${id}" data-id="${id}"
    data-element_type="section" ${attributes}><div class="elementor-container">${inner}</div></section>`

const heading = (text: string, tag = 'h2', id = 'w1') =>
  widget('heading', `<${tag} class="elementor-heading-title">${text}</${tag}>`, id)

const convert = async (body: string, css = '', path = 'some-page', before = '') => {
  const requests: ImageRequest[] = []
  const document = await convertDocument({
    path,
    html: `<html><head><title>some page - Sugarcoated by Lisa</title>
      <meta name="description" content="About the page"></head><body>${before}
      <div data-elementor-type="wp-page">${body}</div></body></html>`,
    styles: parseStyles(css),
    image: (request) => {
      requests.push(request)
      return { file: request.sources[0].url.split('/').pop()!, alt: request.alt }
    },
    icon: (name, svg) => ({ file: `icon-${name}.png`, alt: svg.slice(0, 4) }),
    file: (url, alt) => ({ file: url.split('/').pop()!, alt }),
  })
  return { ...document, data: document.data as any, requests }
}

const css = (id: string, rest: string) =>
  `.elementor-1 .elementor-element.elementor-element-${id}${rest}`

afterEach(() => vi.restoreAllMocks())

describe('Forms taken out of an imported page', () => {
  const block = (label: string, width?: string) => ({
    blockType: 'form',
    ...(width && { width }),
    fields: [{ label }],
    submitLabel: 'Send',
  })
  const page = (...blocks: object[]) => ({ title: 'Cakes', rows: [{ columns: [{ blocks }] }] })
  const linked = (formKey: string, width?: string) => ({
    blockType: 'form',
    form: { formKey },
    ...(width && { width }),
  })

  it('keeps one form for blocks that ask the same', () => {
    const { data, added } = shareForms(page(block('A'), block('A', 'narrow')), 'cakes', {})
    expect(data.rows[0].columns[0].blocks).toEqual([linked('cakes'), linked('cakes', 'narrow')])
    expect(added).toEqual({
      cakes: { title: 'Cakes', fields: [{ label: 'A' }], submitLabel: 'Send' },
    })
  })

  it('links a form another page already has', () => {
    const existing = { other: { title: 'Other', fields: [{ label: 'A' }], submitLabel: 'Send' } }
    const { data, added } = shareForms(page(block('A')), 'cakes', existing)
    expect(data.rows[0].columns[0].blocks).toEqual([linked('other')])
    expect(added).toEqual({})
  })

  it('keeps the form the page had, and gives different forms different names', () => {
    const same = { fields: [{ label: 'A' }], submitLabel: 'Send' }
    const existing = { first: { title: '1', ...same }, mine: { title: '2', ...same } }
    const kept = shareForms(page(block('A')), 'cakes', existing, ['mine'])
    expect(kept.data.rows[0].columns[0].blocks).toEqual([linked('mine')])

    const two = shareForms(page(block('B'), block('C')), 'blog/cakes', {})
    expect(Object.keys(two.added)).toEqual(['blog--cakes', 'blog--cakes-2'])
  })
})

describe('Importer', () => {
  it('fails on a widget it does not know', async () => {
    await expect(convert(section(column(widget('countdown', '10 days', 'abc'))))).rejects.toThrow(
      /countdown.*abc/,
    )
  })

  it('fails on content inside text that it cannot store', async () => {
    const text = widget('text-editor', '<p>Watch</p><iframe src="https://a.ie"></iframe>')
    await expect(convert(section(column(text)))).rejects.toThrow(/iframe/)
  })

  it('fails when a page has no content it recognises', async () => {
    await expect(convert('')).rejects.toThrow(/some-page/)
  })

  it('keeps the title, summary, columns and their widths', async () => {
    const { collection, data } = await convert(
      section(
        column(heading('Left'), { id: 'a', size: 50 }) +
          column(heading('Right'), { id: 'b', size: 50, cls: 'elementor-hidden-phone' }),
      ),
      css('a', '{width:33.333%;}') + css('b', '{width:66.666%;}'),
    )
    expect(collection).toBe('pages')
    expect(data).toMatchObject({ slug: 'some-page', title: 'Some page' })
    expect(data.description).toBe('About the page…')
    const [left, right] = data.rows[0].columns
    expect(left).toMatchObject({ width: 'third', blocks: [{ blockType: 'heading', text: 'Left' }] })
    expect(right).toMatchObject({ width: 'twoThirds', hideOnPhone: true })
  })

  it('turns live styles into presets and says when none fits', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { data } = await convert(
      section(column(heading('One', 'h2', 'a') + heading('Two', 'h5', 'b')), 's1') +
        section(column(heading('Three', 'h2', 'c')), 's2'),
      ':root{--e-global-color-primary:#D6ACAE;}' +
        css('a', '{text-align:center;}') +
        css('a', ' .elementor-heading-title{color:var( --e-global-color-primary );}') +
        css('c', ' .elementor-heading-title{color:#00FF00;}') +
        css('s2', ':not(.x){background-color:var( --e-global-color-primary );}') +
        '@media(max-width:767px){' +
        css('a', '{text-align:right;}') +
        '}',
    )
    expect(data.rows[0].columns[0].blocks).toMatchObject([
      { level: '2', colour: 'pink', align: 'center' },
      { level: '3', colour: 'default', align: 'left' },
    ])
    expect(data.rows[1].background).toBe('pink')
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/#00ff00/i))
  })

  it('stores links to the site itself as addresses on this site', async () => {
    const { data } = await convert(
      section(
        column(
          widget(
            'text-editor',
            '<p>&nbsp;</p><p class="p1"><b>See</b> <a href="https://sugarcoatedbylisa.ie/faq/">here</a></p>',
          ) +
            widget(
              'button',
              '<a class="elementor-button" href="https://sugarcoatedbylisa.ie/contact/"><span class="elementor-button-text">Go</span></a>',
            ),
        ),
      ),
    )
    const [text, button] = data.rows[0].columns[0].blocks
    expect(button).toEqual({ blockType: 'button', label: 'Go', href: '/contact/' })
    // The blank line at the start is gone.
    expect(text.content.root.children).toHaveLength(1)
    expect(text.content.root.children[0].children).toMatchObject([
      { text: 'See', format: 1 },
      { text: ' ' },
      { type: 'link', fields: { url: '/faq/' }, children: [{ text: 'here' }] },
    ])
  })

  it('asks for the best picture and describes one that has no description', async () => {
    const up = 'https://sugarcoatedbylisa.ie/wp-content/uploads/2026/12/'
    const { data, requests } = await convert(
      section(
        column(
          heading('Dessert tables') +
            widget(
              'image',
              `<img src="${up}t.jpg" width="1000" alt="" srcset="${up}t.jpg 1000w, ${up}t-300x450.jpg 300w">`,
              'w2',
            ),
        ),
      ),
    )
    expect(requests).toEqual([
      {
        sources: [
          { url: `${up}t-300x450.jpg`, width: 300 },
          { url: `${up}t.jpg`, width: 1000 },
        ],
        alt: 'Dessert tables',
        width: 1000,
      },
    ])
    expect(data.rows[0].columns[0].blocks[1]).toMatchObject({
      blockType: 'image',
      image: { file: 't-300x450.jpg', alt: 'Dessert tables' },
    })
  })

  it('reads the questions of a form, without its hidden and trap fields', async () => {
    const { data } = await convert(
      section(
        column(
          widget(
            'formidable',
            `<form><input type="hidden" name="a" value="1">
            <div class="frm_form_field frm_required_field frm6 frm_first">
              <label class="frm_primary_label">Name <span class="frm_required">*</span></label>
              <input type="text" placeholder="Your name"></div>
            <div class="frm_form_field frm6"><label class="frm_primary_label">Size
              <span class="frm_required"></span></label>
              <select><option value="6">6"</option><option>8"</option></select></div>
            <div class="frm_form_field"><label class="frm_primary_label">More</label>
              <textarea></textarea></div>
            <div class="frm_form_field"><button type="submit">Submit</button></div>
            <div><label>If you are human, leave this field blank.</label>
              <input type="text" class="frm_form_field frm_verify"></div></form>`,
          ),
        ),
      ),
    )
    expect(data.rows[0].columns[0].blocks[0]).toEqual({
      blockType: 'form',
      submitLabel: 'Submit',
      fields: [
        { label: 'Name', type: 'text', required: true, width: 'half', placeholder: 'Your name' },
        { label: 'Size', type: 'select', required: false, width: 'half', options: '6"\n8"' },
        { label: 'More', type: 'textarea', required: false, width: 'full' },
      ],
    })
  })

  it('fails on form text it cannot store, but not on the trap for robots', async () => {
    const page = (extra: string, hint = '') =>
      convert(
        section(
          column(
            widget(
              'formidable',
              `<form><legend class="frm_screen_reader">Form</legend>${extra}
              <div class="frm_form_field"><label class="frm_primary_label">Name</label>
                <input type="text">${hint}</div>
              <div class="frm_form_field"><div class="frm_submit"><button type="submit">Send</button></div></div>
              <div><label>If you are human, leave this blank.</label>
                <input type="text" class="frm_form_field frm_verify"></div></form>`,
            ),
          ),
        ),
      )

    await expect(page('')).resolves.toBeTruthy()
    await expect(page('<div class="frm_description"><p>Two weeks</p></div>')).rejects.toThrow(
      /Two weeks/,
    )
    await expect(page('', '<p>First and last</p>')).rejects.toThrow(/First and last/)
  })

  it('refuses links that are unsafe or lead to files of the live site', async () => {
    for (const href of [
      'javascript:alert(1)',
      'java\nscript:alert(1)',
      'data:text/html,x',
      '/wp-content/uploads/a.pdf',
      'wp-content/uploads/a.pdf',
      '//sugarcoatedbylisa.ie/wp-login.php',
      'https://www.sugarcoatedbylisa.ie/wp-content/uploads/a.pdf',
    ]) {
      expect(() => localHref(href), href).toThrow()
    }
    expect(localHref('/contact/')).toBe('/contact/')
    expect(localHref('https://sugarcoatedbylisa.ie/faq/?a=1#b')).toBe('/faq/?a=1#b')
    expect(localHref('mailto:a@b.ie')).toBe('mailto:a@b.ie')
    expect(localHref('https://other.ie/wp-content/a.pdf')).toBe('https://other.ie/wp-content/a.pdf')
    expect(localHref('')).toBeUndefined()

    const text = widget('text-editor', '<p><a href="javascript:alert(1)">Press</a></p>')
    await expect(convert(section(column(text)))).rejects.toThrow(/javascript/)
  })

  it('only fetches from the live site, over https', () => {
    expect(liveAddress('https://sugarcoatedbylisa.ie/weddings/')).toBe(
      'https://sugarcoatedbylisa.ie/weddings/',
    )
    for (const url of [
      'http://sugarcoatedbylisa.ie/',
      'https://sugarcoatedbylisa.ie.evil.com/',
      'https://sugarcoatedbylisa.ie@evil.com/',
      'https://sugarcoatedbylisa.ie:8443/',
      'http://169.254.169.254/',
      'file:///etc/passwd',
      '/weddings/',
    ]) {
      expect(() => liveAddress(url), url).toThrow()
    }
  })

  it('says when an underline is dropped', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const text = (style: string) =>
      convert(section(column(widget('text-editor', `<p><span style="${style}">Note</span></p>`))))

    await text('text-decoration: none')
    expect(warn).not.toHaveBeenCalled()
    await text('text-decoration: underline')
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/underline.*Note/))
  })

  it('names a resized copy made by the page builder without its folder', () => {
    const url = 'https://sugarcoatedbylisa.ie/wp-content/uploads/elementor/thumbs/Cake-r2f7.jpeg'

    expect(claimName({}, url)).toBe('cake-r2f7')
  })

  it('fails when two pictures would get the same file name', () => {
    const up = 'https://sugarcoatedbylisa.ie/wp-content/uploads/2026/12/'
    const names = {}
    expect(claimName(names, `${up}Cake.1-683x1024.jpeg`)).toBe('2026-12-cake-1')
    // Other sizes of the same picture are fine.
    expect(claimName(names, `${up}Cake.1.jpeg`)).toBe('2026-12-cake-1')
    expect(claimName(names, `${up}Cake.1-scaled.jpeg`)).toBe('2026-12-cake-1')
    for (const other of ['Cake-1.jpeg', 'cake.1.jpeg', 'Cake.1.png']) {
      expect(() => claimName(names, up + other), other).toThrow(/same name/)
    }
  })

  it('puts the title the theme shows above the page first', async () => {
    const { data } = await convert(
      section(column(heading('Next'))),
      '',
      'some-page',
      '<div class="page-header"><h1 class="entry-title">Kid&#8217;s Corner</h1></div>',
    )
    expect(data.rows[0].columns[0].blocks[0]).toMatchObject({
      blockType: 'heading',
      text: 'Kid’s Corner',
      level: '1',
    })
  })

  it('keeps a line break inside a heading', async () => {
    const { data } = await convert(section(column(heading('One<br>Two &amp; three'))))
    expect(data.rows[0].columns[0].blocks[0].text).toBe('One\nTwo & three')
  })

  it('reads questions, answers and the pictures in them', async () => {
    const item = (question: string, answer: string) =>
      `<div class="elementor-toggle-item"><div class="elementor-tab-title">
        <a class="elementor-toggle-title">${question}</a></div>
        <div class="elementor-tab-content">${answer}</div></div>`
    const up = 'https://sugarcoatedbylisa.ie/wp-content/uploads/2020/08/'
    const page = (...items: string[]) => convert(section(column(widget('toggle', items.join('')))))

    const { data } = await page(
      item('Delivery?', '<p>Yes,<br>of course.</p><p>Ask me.</p>'),
      item('How much?', `<p><img src="${up}guide.png" width="800" alt=""></p>`),
    )
    expect(data.rows[0].columns[0].blocks[0]).toEqual({
      blockType: 'faq',
      items: [
        { question: 'Delivery?', answer: 'Yes,\nof course.\n\nAsk me.' },
        { question: 'How much?', images: [{ image: { file: 'guide.png', alt: 'How much?' } }] },
      ],
    })
    await expect(page(item('Q', '<a href="/contact/">Ask</a>'))).rejects.toThrow(/<a>/)
    await expect(page(item('Q', `<img src="${up}a.png"><p>Below</p>`))).rejects.toThrow(/below/i)
  })

  it('reads a slider of comments, without its repeated slides', async () => {
    const slide = (quote: string, name: string, cls = '') =>
      `<div class="swiper-slide ${cls}"><div class="elementor-testimonial__text">${quote}</div>
        <cite><span class="elementor-testimonial__name">${name}</span></cite></div>`
    const { data } = await convert(
      section(
        column(
          widget(
            'testimonial-carousel',
            slide('Lovely <br>cake', ' Ann') + slide('Again', 'Bob', 'swiper-slide-duplicate'),
          ),
        ),
        's1',
        `data-settings='{"shape_divider_top":"clouds"}'`,
      ),
      css('s1', ':not(.x){background-color:#E6E6E6;}'),
    )
    expect(data.rows[0]).toMatchObject({ background: 'grey', edge: 'clouds' })
    expect(data.rows[0].columns[0].blocks[0]).toEqual({
      blockType: 'testimonials',
      items: [{ quote: 'Lovely\ncake', name: 'Ann' }],
    })
  })

  it('makes a column of each box with an icon', async () => {
    const box = (id: string, title: string, text: string) =>
      widget(
        'icon-box',
        `<span class="elementor-icon"><svg class="e-font-icon-svg e-fas-birthday-cake"></svg></span>
        <h3 class="elementor-icon-box-title"><span>${title}</span></h3>
        <p class="elementor-icon-box-description"></p><div style="text-align:left">${text}</div>`,
        id,
      )
    const { data } = await convert(
      section(
        column(box('a', 'Baking', '<p>Learn</p><p><b>Ages 10+</b></p>') + box('b', 'Icing', 'Ice')),
      ),
      css('a', '{width:30%;}') + css('b', '{width:30%;}'),
    )
    expect(data.rows[0].align).toBe('top')
    expect(data.rows[0].columns).toHaveLength(2)
    const [icon, title, text] = data.rows[0].columns[0].blocks
    expect(icon).toEqual({
      blockType: 'image',
      image: { file: 'icon-birthday-cake.png', alt: '<svg' },
      width: 'icon',
    })
    expect(title).toMatchObject({ blockType: 'heading', text: 'Baking', align: 'center' })
    expect(text.content.root.children).toHaveLength(2)
    expect(text.content.root.children[1].children[0]).toMatchObject({ text: 'Ages 10+', format: 1 })
  })

  it('keeps rows of pink boxes apart', async () => {
    const box = (id: string) =>
      column(
        widget(
          'image-box',
          `<h3 class="elementor-image-box-title">Box<br> ${id}</h3>
          <p class="elementor-image-box-description">First<br><br>Last</p>`,
          `w${id}`,
        ),
        { id, size: 50 },
      )
    const { data } = await convert(
      section(column(section(box('a') + box('b'), 's2') + section(box('c') + box('d'), 's3'))),
      ['a', 'b', 'c', 'd'].map((id) => css(id, '{background-color:#D6ACAE;}')).join(''),
    )
    const sets = data.rows.flatMap((row: any) => row.columns[0].blocks)
    expect(sets).toHaveLength(2)
    expect(sets[0]).toMatchObject({ blockType: 'features', style: 'boxes' })
    expect(sets[0].items[0]).toMatchObject({ title: 'Box\na', text: 'First\n\nLast' })
  })

  it('keeps pink boxes under each other apart', async () => {
    const { data } = await convert(
      section(
        column(
          section(column(heading('One'), { id: 'a' }), 's2') +
            section(column(heading('Two'), { id: 'b' }), 's3'),
        ),
      ),
      ['a', 'b'].map((id) => css(id, '{background-color:#D6ACAE;}')).join(''),
    )
    expect(data.rows.map((row: any) => row.columns[0])).toMatchObject([
      { box: 'pink', blocks: [{ text: 'One' }] },
      { box: 'pink', blocks: [{ text: 'Two' }] },
    ])
  })

  it('stores the files that buttons lead to, and how the buttons look', async () => {
    const button = (href: string) =>
      widget(
        'button',
        `<a class="elementor-button" href="${href}"><span>Recipes</span></a>`,
        'w1',
        'elementor-align-justify',
      )
    const { data } = await convert(
      section(
        column(button('https://sugarcoatedbylisa.ie/wp-content/uploads/2025/08/Recipes.pdf')),
      ),
      css('w1', ' .elementor-button{background-color:#FCEEEE;}'),
    )
    expect(data.rows[0].columns[0].blocks[0]).toEqual({
      blockType: 'button',
      label: 'Recipes',
      file: { file: 'Recipes.pdf', alt: 'Recipes' },
      colour: 'blush',
      fullWidth: true,
    })
    await expect(
      convert(
        section(column(button('https://sugarcoatedbylisa.ie/wp-content/uploads/2025/08/a.zip'))),
      ),
    ).rejects.toThrow(/a\.zip/)
  })

  it('puts a picture pulled up behind the one before it in the same block', async () => {
    const up = 'https://sugarcoatedbylisa.ie/wp-content/uploads/2020/08/'
    const image = (file: string, id: string) =>
      widget('image', `<img src="${up}${file}" width="800" alt="${file}">`, id)
    const { data } = await convert(
      section(column(section(column(image('lisa.jpg', 'a') + image('dust.jpg', 'b')), 's2'))),
      css('a', ' img{width:22%;border-radius:147px 147px 147px 147px;}') +
        css('b', ' > .elementor-widget-container{margin:-289px 0px 0px 0px;}') +
        css('s2', '{box-shadow:0px 13px 85px -17px #000;}'),
    )
    expect(data.rows[0].columns[0]).toMatchObject({ box: 'white' })
    expect(data.rows[0].columns[0].blocks).toEqual([
      {
        blockType: 'image',
        image: { file: 'lisa.jpg', alt: 'lisa.jpg' },
        width: 'small',
        shape: 'round',
        behind: { file: 'dust.jpg', alt: 'dust.jpg' },
      },
    ])
  })

  it('reads hints, names in two parts, tick boxes and the title of a form', async () => {
    const field = (label: string, inner: string, cls = '') =>
      `<div class="frm_form_field ${cls}"><div class="frm_primary_label">${label}</div>${inner}</div>`
    const part = (name: string) =>
      `<div class="frm_form_field frm_form_subfield-first"><label class="frm_screen_reader">${name}</label>
        <input type="text"><div class="frm_description">${name}</div></div>`
    const tick = (label: string, extra = '') =>
      `<div class="frm_checkbox"><label><input type="checkbox" ${extra}> ${label}</label></div>`
    const form = (fields: string) =>
      convert(
        section(
          column(
            widget('shortcode', `<form>${fields}<button type="submit">Submit</button></form>`),
          ),
        ),
      )

    const { data } = await form(
      `<h3 class="frm_form_title">Book a party</h3>` +
        field('Date', '<input type="text"><div class="frm_description">Two weeks</div>') +
        field('Contact', part('First Name') + part('Last Name'), 'frm_required_field') +
        field('Year', tick('Junior') + tick('Senior')) +
        field('I understand', tick('', 'checked')) +
        field('Level', '<select><option value=""> </option><option>New</option></select>'),
    )
    const [title, stored] = data.rows[0].columns[0].blocks
    expect(title).toMatchObject({ blockType: 'heading', text: 'Book a party', level: '3' })
    const usual = { required: false, width: 'full' }
    expect(stored.fields).toEqual([
      { ...usual, label: 'Date', type: 'text', help: 'Two weeks' },
      { ...usual, label: 'Contact', type: 'name', required: true },
      { ...usual, label: 'Year', type: 'checkboxes', options: 'Junior\nSenior' },
      { ...usual, label: 'I understand', type: 'checkbox', ticked: true },
      { ...usual, label: 'Level', type: 'select', placeholder: 'Please choose', options: 'New' },
    ])

    for (const prefilled of [
      field('Name', '<input type="text" value="Ann">'),
      field('More', '<textarea>Words</textarea>'),
      field('Size', '<select><option>S</option><option selected>M</option></select>'),
      field('Year', tick('Junior', 'checked') + tick('Senior')),
    ]) {
      await expect(form(prefilled)).rejects.toThrow(/filled in/)
    }
  })

  it('keeps how columns line up, and text before pictures on phones', async () => {
    const two = column(heading('A'), { id: 'a', size: 50 }) + column('', { id: 'b', size: 50 })
    const reversed = section(two, 's1').replace('elementor-section ', '$&elementor-reverse-mobile ')
    const { data } = await convert(reversed)
    expect(data.rows[0]).toMatchObject({ align: 'top', reverseOnPhone: true })

    const centred = await convert(
      section(two),
      css(
        's1',
        ' > .elementor-container > .elementor-column > .elementor-widget-wrap{align-content:center;}',
      ),
    )
    expect(centred.data.rows[0].align).toBeUndefined()
  })

  it('notes headings that are much smaller on phones', async () => {
    const { data } = await convert(
      section(column(heading('One', 'h2', 'a') + heading('Two', 'h2', 'b'))),
      '@media(max-width:767px){' +
        css('a', ' .elementor-heading-title{font-size:25px;}') +
        css('b', ' .elementor-heading-title{font-size:40px;}') +
        '}',
    )
    const [one, two] = data.rows[0].columns[0].blocks
    expect(one).toMatchObject({ smallOnPhone: true })
    expect(two).not.toHaveProperty('smallOnPhone')
  })

  it('starts a new row where the live page leaves a large gap', async () => {
    const { data } = await convert(
      section(column(heading('One', 'h2', 'a') + section(column(heading('Two', 'h2', 'b')), 's2'))),
      css('s1', ':not(.x){background-color:#E6E6E6;}') +
        css('b', ' > .elementor-widget-container{margin:100px 0px 0px 0px;}'),
    )
    expect(data.rows).toMatchObject([
      { background: 'grey', columns: [{ blocks: [{ text: 'One' }] }] },
      { background: 'grey', spacing: 'largeAbove', columns: [{ blocks: [{ text: 'Two' }] }] },
    ])
  })

  const signUp = (extra = '') =>
    widget(
      'html',
      `<style>a{}</style><div id="mc_embed_signup"><form>
        <div class="indicates-required"><span class="asterisk">*</span> indicates required</div>
        <div class="mc-field-group"><label>First Name</label><input type="text" value=""></div>
        <div class="mc-field-group"><label>Email <span class="asterisk">*</span></label>
          <input type="email" required value=""></div>${extra}
        <div hidden><input type="hidden" name="tags" value="1"></div>
        <div aria-hidden="true"><input type="text" name="trap"></div>
        <input type="submit" value="Register"></form></div><script>x()</script>`,
    )

  it('reads a newsletter sign-up form, and fails on parts of it it does not know', async () => {
    const { data } = await convert(
      section(column(signUp())),
      css('w1', '{--container-widget-width:50%;}'),
    )
    const [form] = data.rows[0].columns[0].blocks
    expect(form).toEqual({
      blockType: 'form',
      note: '* indicates required',
      submitLabel: 'Register',
      width: 'narrow',
      fields: [
        { label: 'First Name', type: 'text', required: false, width: 'full' },
        { label: 'Email', type: 'email', required: true, width: 'full' },
      ],
    })
    for (const extra of ['<p>We share this</p>', '<select></select>']) {
      await expect(convert(section(column(signUp(extra))))).rejects.toThrow(/Cannot store/)
    }
    await expect(convert(section(column(widget('html', '<p>Hi</p>'))))).rejects.toThrow(/Unknown/)

    // Beside the form, not in it.
    for (const beside of ['<p>Only ten places</p>', '<form><input type="text"></form>']) {
      const more = signUp().replace('<script>', `${beside}<script>`)
      await expect(convert(section(column(more)))).rejects.toThrow(/Cannot store/)
    }
  })

  it('keeps the introduction of a form', async () => {
    const { data } = await convert(
      section(
        column(
          widget(
            'formidable',
            `<form><div class="frm_form_fields"><fieldset><h3 class="frm_form_title">Free class</h3>
              <div class="frm_description"><p>Sign up here</p></div><div class="frm_form_field">
              <label class="frm_primary_label">Name</label><input type="text"></div>
              </fieldset></div></form>`,
          ),
        ),
      ),
    )
    const blocks = data.rows[0].columns[0].blocks
    expect(blocks.map((b: any) => b.blockType)).toEqual(['heading', 'richText', 'form'])
    expect(blocks[1].content.root.children[0].children[0].text).toBe('Sign up here')
  })

  it('keeps every introduction of a form, and fails on one after the questions', async () => {
    const form = (before: string, after = '') =>
      convert(
        section(
          column(
            widget(
              'formidable',
              `<form><div class="frm_form_fields"><fieldset>${before}
                <div class="frm_fields_container"><div class="frm_form_field">
                <label class="frm_primary_label">Name</label><input type="text"></div></div>
                ${after}</fieldset></div></form>`,
            ),
          ),
        ),
      )
    const intro = (text: string) => `<div class="frm_description"><p>${text}</p></div>`
    const { data } = await form(intro('First') + intro('Second'))
    const [stored] = data.rows[0].columns[0].blocks
    const texts = stored.content.root.children.map((p: any) => p.children[0].text)
    expect(texts).toEqual(['First', 'Second'])
    await expect(form(intro('First'), intro('Last'))).rejects.toThrow(/Last/)
  })

  it('keeps headings in the text of a box with an icon', async () => {
    const box = (id: string, more = '') =>
      widget(
        'icon-box',
        `<h3 class="elementor-icon-box-title">Title ${id}</h3><p>Text</p>${more}`,
        id,
      )
    const { data } = await convert(section(column(box('a', '<h3>Another</h3>') + box('b'))))
    const [first] = data.rows[0].columns
    expect(first.blocks[0]).toMatchObject({ blockType: 'heading', text: 'Title a' })
    expect(JSON.stringify(first.blocks[1])).toContain('Another')
    expect(JSON.stringify(first.blocks[1])).not.toContain('Title a')
  })

  it('reads lists with icons, and icons on their own', async () => {
    const svg = (name: string) => `<svg class="e-font-icon-svg e-far-${name}"></svg>`
    const { data } = await convert(
      section(
        column(
          widget(
            'icon-list',
            `<ul><li><span class="elementor-icon-list-icon">${svg('arrow-right')}</span>
              <span class="elementor-icon-list-text">Has wow</span></li></ul>`,
            'a',
          ) + widget('icon', `<div class="elementor-icon">${svg('arrow-down')}</div>`, 'b'),
        ),
      ),
      css('a', ' .elementor-icon-list-text{color:#FFFFFF;font-weight:700;}') +
        css('a', ' > .elementor-widget-container{padding:0px 0px 0px 150px;}') +
        css('b', ' .elementor-icon svg{fill:#FFFFFF;}'),
    )
    const [list, icon] = data.rows[0].columns[0].blocks
    expect(list).toMatchObject({ bullets: 'arrows', indent: true, colour: 'white' })
    expect(list.content.root.children[0].children[0].children[0]).toMatchObject({
      text: 'Has wow',
      format: 1,
    })
    expect(icon).toMatchObject({ width: 'icon', image: { file: 'icon-arrow-down-ffffff.png' } })
  })

  it('cuts text at a table, keeping all of it', async () => {
    const table = '<table><tr><td><b>Stage 1</b></td><td>Stage 2</td></tr></table>'
    const { data } = await convert(
      section(
        column(widget('text-editor', `<div><p>Before</p><div>${table}</div><p>After</p></div>`)),
      ),
    )
    const [before, middle, after] = data.rows[0].columns[0].blocks
    expect(before.content.root.children[0].children[0].text).toBe('Before')
    expect(middle).toEqual({ blockType: 'table', rows: [{ cells: 'Stage 1\nStage 2' }] })
    expect(after.content.root.children[0].children[0].text).toBe('After')

    const linked = table.replace('Stage 2', '<a href="/a/">Stage 2</a>')
    const text = widget('text-editor', linked)
    await expect(convert(section(column(text)))).rejects.toThrow(/<a> in a table/)
  })

  it('puts the things in a grid side by side', async () => {
    const box = (id: string, inner: string) =>
      `<div class="elementor-element elementor-element-${id}" data-id="${id}"
        data-element_type="container">${inner}</div>`
    const grid = (columns: number) =>
      css('g', `{--display:grid;--e-con-grid-template-columns:repeat(${columns}, 1fr);}`)
    const page = box('g', heading('A', 'h2', 'a') + heading('B', 'h2', 'b'))
    const { data } = await convert(page, grid(2))
    expect(data.rows[0].align).toBe('top')
    expect(data.rows[0].columns).toMatchObject([
      { width: 'half', blocks: [{ text: 'A' }] },
      { width: 'half', blocks: [{ text: 'B' }] },
    ])
    const three = page.replace(/<\/div>$/, `${heading('C', 'h2', 'c')}</div>`)
    await expect(convert(three, grid(2))).rejects.toThrow(/several lines/)
  })

  it('notes buttons with small words', async () => {
    const button = widget('button', '<a href="/a/">Go</a>')
    const { data } = await convert(
      section(column(button)),
      css('w1', ' .elementor-button{font-size:1.4rem;}'),
    )
    expect(data.rows[0].columns[0].blocks[0].small).toBe(true)
  })

  it('reads the widths that live styles leave out on phones', () => {
    const styles = parseStyles(
      `@media(min-width:768px){${css('a', '{--width:25%;}')}}${css('b', '{--width:75%;}')}`,
    )
    expect(styles.get('a', '--width')).toBe('25%')
    expect(styles.get('b', '--width')).toBe('75%')
  })

  it('notes lists with space between their lines', async () => {
    const list = (line: string) => widget('text-editor', `<ul><li>${line}</li></ul>`)
    const spaced = await convert(section(column(list('<p>One</p>'))))
    expect(spaced.data.rows[0].columns[0].blocks[0].spacedList).toBe(true)
    const plain = await convert(section(column(list('One'))))
    expect(plain.data.rows[0].columns[0].blocks[0]).not.toHaveProperty('spacedList')
  })

  it('joins lines typed one by one into paragraphs', async () => {
    const text = '<div>One</div><div>Two</div><div>&nbsp;</div><div><b>Three</b></div>'
    const { data } = await convert(section(column(widget('text-editor', text))))
    const paragraphs = data.rows[0].columns[0].blocks[0].content.root.children
    expect(paragraphs).toHaveLength(2)
    expect(paragraphs[0].children.map((n: any) => n.text ?? n.type)).toEqual([
      'One',
      'linebreak',
      'Two',
    ])
  })

  it('keeps the colour of a first line that has its own', async () => {
    const text =
      '<p>&nbsp;</p><h5><span style="color: #bf778f;"><b>Introducing</b></span></h5><p>School</p>'
    const { data } = await convert(section(column(widget('text-editor', text))))
    expect(data.rows[0].columns[0].blocks).toMatchObject([
      { colour: 'rose', content: { root: { children: [{ tag: 'h5' }] } } },
      { colour: 'default', content: { root: { children: [{ type: 'paragraph' }] } } },
    ])
  })

  it('leaves out files for paying members, but keeps the name of the button', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const button = (address: string) =>
      section(column(widget('button', `<a href="${address}">Guide</a>`)))
    const file = button('https://sugarcoatedbylisa.ie/wp-content/uploads/2026/01/a.pdf')
    const { data } = await convert(file, '', 'business-resources')
    expect(data.rows[0].columns[0].blocks).toEqual([{ blockType: 'button', label: 'Guide' }])

    const video = await convert(button('https://youtu.be/a'), '', 'business-resources')
    expect(video.data.rows[0].columns[0].blocks[0].href).toBe('https://youtu.be/a')
    const elsewhere = await convert(file)
    expect(elsewhere.data.rows[0].columns[0].blocks[0].file.file).toBe('a.pdf')
  })

  it('never copies a file that is for sale, whichever page links to it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const uploads = 'https://sugarcoatedbylisa.ie/wp-content/uploads'
    for (const file of [
      '2025/07/Sugarcoated-Summer-Bakes-Pack.pdf',
      '2025/08/Back-to-School-Recipes.-A4.pdf',
      '2025/07/Top-tips-for-Baking-with-Kids-at-Home.pdf',
      '2026/12/sugarcoated%2Dsummer-bakes-pack-1.PDF',
      '2025/08/Animal-Kingdom-Summer-Camp.pdf.pdf',
    ]) {
      const link = widget('button', `<a href="${uploads}/${file}">Pack</a>`)
      const { data } = await convert(section(column(link)), '', 'childrens-corner')
      expect(data.rows[0].columns[0].blocks, file).toEqual([{ blockType: 'button', label: 'Pack' }])
    }
  })

  it('shows things for sale side by side, without their files', async () => {
    const item = (name: string) => `<div class="edd_download">
      <h3 class="edd_download_title"><a href="https://sugarcoatedbylisa.ie/downloads/a/">${name}</a></h3>
      <div class="edd_download_excerpt"><p>Salt &amp; sugar</p></div>
      <button><span class="edd-add-to-cart-label">€5&nbsp;– Buy</span></button></div>`
    const shop = `<div class="edd_downloads_list">${item('One')}${item('Two')}</div>`
    const { data } = await convert(
      section(column(heading('Shop', 'h2', 'a') + widget('shortcode', shop, 'b'))),
    )
    const columns = data.rows.at(-1).columns
    expect(columns).toHaveLength(2)
    expect(columns[0].blocks).toMatchObject([
      { blockType: 'heading', text: 'One' },
      { content: { root: { children: [{ children: [{ text: 'Salt & sugar' }] }] } } },
      { blockType: 'button', label: '€5 – Buy', href: '/downloads/a/' },
    ])

    for (const more of [
      shop.replace('<button>', '<p>Ends soon</p><button>'),
      shop.replace('<button>', '<div class="edd_download_excerpt">Second text</div><button>'),
      `<p>Our shop</p>${shop}`,
    ]) {
      const page = section(column(widget('shortcode', more)))
      await expect(convert(page)).rejects.toThrow(/Cannot store/)
    }
  })

  it('shows the notice of a page for members, and fails on other text it would lose', async () => {
    const page = (content: string) =>
      convertDocument({
        path: 'recipes',
        html: `<title>Recipes</title><body class="elementor-template-canvas">
          <div class="page-header"><h1 class="entry-title">Recipes</h1></div>
          <div class="page-content">${content}</div>`,
        styles: parseStyles(''),
        image: () => ({ file: '', alt: '' }),
        icon: () => ({ file: '', alt: '' }),
        file: () => ({ file: '', alt: '' }),
      })
    const back = 'https%3A%2F%2Fsugarcoatedbylisa.ie%2Frecipes%2F'
    const { data } = (await page(`<div class="pmpro_content_message">
      <h2 class="pmpro_card_title">Members only</h2><div class="pmpro_card_content"><p>Join first.</p>
      <p><a href="https://sugarcoatedbylisa.ie/membership-options/">See levels</a></p></div>
      <div class="pmpro_card_actions">A member?
      <a href="https://sugarcoatedbylisa.ie/login/?redirect_to=${back}">Log in</a></div></div>`)) as any
    expect(data.plainPage).toBe(true)
    expect(data.rows[0].columns[0].blocks).toMatchObject([
      { text: 'Recipes', level: '1' },
      { text: 'Members only' },
      { blockType: 'richText' },
      { label: 'See levels', href: '/membership-options/' },
    ])
    expect(JSON.stringify(data.rows[1])).toContain('/login/?redirect_to=%2Frecipes%2F')

    await expect(page('<p>Something else</p>')).rejects.toThrow(/Something else/)
  })
})

describe('Importing posts', () => {
  const listing = `<article class="elementor-post"><h3 class="elementor-post__title">
    <a href="https://sugarcoatedbylisa.ie/blog/a-post/">A post</a></h3>
    <div class="elementor-post__excerpt"><p>The words the list shows </p></div>
    <span class="elementor-post-author"> Lisa Ryan</span></article>`

  const grid = (inner: string, id = 'g1') =>
    `<div class="elementor-element elementor-element-${id}" data-id="${id}"
      data-element_type="container">${inner}</div>`
  const gridCss = (id: string) =>
    css(id, '{--display:grid;--e-con-grid-template-columns:repeat(2, 1fr);}')

  const picture = (name: string, id: string, link?: string) => {
    const img = `<img class="size-medium" width="200" height="300"
      src="https://sugarcoatedbylisa.ie/wp-content/uploads/2025/02/${name}.jpg">`
    return widget('image', link ? `<a href="${link}">${img}</a>` : img, id)
  }
  const text = (inner: string, id = 't1') => widget('text-editor', inner, id)

  const post = async (body: string, styles = '', path = 'blog/a-post') => {
    const result = await convertDocument({
      path,
      html: `<html><head><title>A post - Sugarcoated by Lisa</title>
        <meta name="description" content="For search engines.">
        <meta property="article:published_time" content="2025-03-05T17:17:43+00:00"></head><body>
        <h1 class="entry-title">A post</h1>
        <div data-elementor-type="wp-post">${body}</div></body></html>`,
      styles: parseStyles(styles),
      listing,
      image: ({ sources, alt }) => ({ file: sources[0].url.split('/').pop()!, alt }),
      icon: (name) => ({ file: `${name}.png`, alt: name }),
      file: (url, alt) => ({ file: url, alt }),
    })
    return { ...result, data: result.data as any }
  }

  it('keeps a post of words as text, with what the list of posts shows', async () => {
    const { collection, data } = await post(grid(text('<p>Hello there</p>')))

    expect(collection).toBe('posts')
    expect(data).toMatchObject({
      title: 'A post',
      date: '2025-03-05T17:17:43.000Z',
      category: 'blog',
      author: 'Lisa Ryan',
      excerpt: 'The words the list shows',
      description: 'For search engines.',
    })
    expect(data.body.root.children).toHaveLength(1)
    expect(data.rows).toBeUndefined()
  })

  it('fails when the list of posts it was given does not show the post', async () => {
    await expect(post(text('<p>Hi</p>'), '', 'blog/not-listed')).rejects.toThrow(
      /blog\/not-listed.*list of posts/,
    )
  })

  it('lays out a post with things side by side, pictures at their size', async () => {
    const body = grid(picture('one', 'i1') + text('<p>Beside it</p>'))
    const { data } = await post(body, gridCss('g1'))

    expect(data.body).toBeUndefined()
    const [row] = data.rows
    expect(row.columns.map((column: any) => column.width)).toEqual(['half', 'half'])
    expect(row.columns[0].blocks[0]).toMatchObject({ blockType: 'image', width: 'thumb' })
    expect(row.columns[1].blocks[0].blockType).toBe('richText')
  })

  it('lays out a post with a button', async () => {
    const button = widget(
      'button',
      '<a href="https://sugarcoatedbylisa.ie/membership-options/">JOIN NOW</a>',
      'b1',
    )
    const { data } = await post(grid(text('<p>Join</p>')) + grid(button, 'g2'))

    expect(JSON.stringify(data.rows)).toContain('"label":"JOIN NOW","href":"/membership-options/"')
    expect(JSON.stringify(data.rows)).toContain('Join')
  })

  it('leaves out a picture link that goes nowhere, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const body = grid(picture('one', 'i1', 'http://3.%20Textured%20Cakes') + picture('two', 'i2'))
    const { data } = await post(body, gridCss('g1'))

    expect(data.rows[0].columns[0].blocks[0].href).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Textured'))
  })

  it('notes that a post has space between the lines of its lists', async () => {
    const spaced = await post(text('<ul><li><p>One</p></li><li><p>Two</p></li></ul>'))
    const close = await post(text('<ul><li>One</li><li>Two</li></ul>'))

    expect(spaced.data.spacedList).toBe(true)
    expect(close.data.spacedList).toBeUndefined()
  })

  it("leaves out pictures that are other people's work, and their empty places", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const theirs = '05755f51335b2db74b1fde50073abfdd'
    const body = grid(picture(theirs, 'i1') + text('<p>Beside it</p>'))
    const main = `<meta property="og:image"
      content="https://sugarcoatedbylisa.ie/wp-content/uploads/2025/02/${theirs}.jpg">`
    const { data } = await post(main + body, gridCss('g1'))

    expect(data.rows).toBeUndefined()
    expect(data.image).toBeUndefined()
    expect(JSON.stringify(data)).not.toContain(theirs)
    expect(JSON.stringify(data.body)).toContain('Beside it')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(theirs))
  })

  it('keeps underlined words underlined', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { data } = await post(
      text('<p><span style="text-decoration: underline;">Venue:</span> here</p>'),
    )

    const [first, second] = data.body.root.children[0].children
    expect(first).toMatchObject({ text: 'Venue:', format: 8 })
    expect(second).toMatchObject({ format: 0 })
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('Importing products', () => {
  const uploads = 'https://sugarcoatedbylisa.ie/wp-content/uploads'
  const listing = ['first', 'a-cake']
    .map(
      (slug) =>
        `<ul class="products"><li class="product"><a class="woocommerce-LoopProduct-link"
          href="https://sugarcoatedbylisa.ie/product/${slug}/">x</a></li></ul>`,
    )
    .join('')
  const picture = (name: string) =>
    `<div class="woocommerce-product-gallery__image"><img src="${uploads}/${name}-600x800.jpg"></div>`
  const money = (amount: string) => `<span class="amount"><bdi><span>€</span>${amount}</bdi></span>`

  const product = async ({
    price = money('8.50'),
    pictures = '',
    form = '',
    tabs = '',
    more = '',
  }) => {
    const result = await convertDocument({
      path: 'product/a-cake',
      html: `<html><head><title>A cake</title></head><body>
        <div class="product type-product product_cat-booking-links product_cat-gift-card">
        ${pictures}<div class="summary"><h1 class="product_title">A cake</h1>
        <p class="price">${price}</p>
        <div class="woocommerce-product-details__short-description"><p>See the
          <a href="https://sugarcoatedbylisa.ie/terms-and-conditions/">terms</a></p></div>
        <form class="cart">${form}<div class="quantity"><label>Quantity</label></div>
          <button>Add to cart</button></form>${more}
        <div class="product_meta">Category: Booking Links</div></div>
        <div class="woocommerce-tabs"><ul class="tabs"><li>Reviews (0)</li></ul>${tabs}</div>
        </div></body></html>`,
      styles: parseStyles(''),
      listing,
      image: ({ sources, alt }) => ({ file: sources[0].url.split('/').pop()!, alt }),
      icon: (name) => ({ file: `${name}.png`, alt: name }),
      file: (url, alt) => ({ file: url, alt }),
    })
    return result.data as any
  }
  const textOf = (node: any): string =>
    (node.text ?? '') + (node.children ?? []).map(textOf).join('')
  const linesOf = (content: any) =>
    content.root.children.flatMap((n: any) =>
      n.type === 'list' ? n.children.map(textOf) : [textOf(n)],
    )

  it('keeps the price and links beside the pictures, its sections and its place in the shop', async () => {
    const data = await product({ pictures: picture('one') + picture('two') + picture('one') })
    expect(data).toMatchObject({
      slug: 'a-cake',
      name: 'A cake',
      position: 2,
      categories: ['booking-links', 'gift-card'],
      image: { file: 'one-600x800.jpg' },
      gallery: [{ image: { file: 'two-600x800.jpg' } }],
    })
    expect(data).not.toHaveProperty('price')
    expect(linesOf(data.details)).toEqual(['€8.50', 'See the terms'])
    expect(JSON.stringify(data.details)).toContain('"/terms-and-conditions/"')
    expect(data.moreDetails).toBeUndefined()
  })

  it('leaves out the words for screen readers in a price range, and stops on a sale', async () => {
    const range = `${money('20.00')} <span>–</span> ${money('200.00')}
      <span class="screen-reader-text">Price range: €20.00 through €200.00</span>`
    expect(linesOf((await product({ price: range })).details)[0]).toBe('€20.00 – €200.00')
    const sale = `<del>${money('9.00')}</del><ins>${money('8.00')}</ins>`
    await expect(product({ price: sale })).rejects.toThrow(/sale price/)
  })

  it('lists what is asked with an order, with choices and hints', async () => {
    const asked = `<div class="wapf-field-container"><div class="wapf-field-label"><label>
        <span>Where did you book?</span> <abbr>*</abbr></label></div>
        <select><option value="">Choose an option</option><option value="1">Email</option>
        <option value="2">Phone</option></select>
        <div class="wapf-field-description">So I can find it</div></div>
      <div class="yith-wapo-addon"><h3 class="wapo-addon-title">Delivery</h3>
        <label class="yith-wapo-addon-label">By post <small>(<span>+</span>€4.00)</small></label>
        <label class="yith-wapo-addon-label">Pick up</label></div>
      <div class="yith-wapo-addon yith-wapo-addon-type-html_text"><p>Email your picture</p></div>
      <table class="variations"><tr><th class="label"><label>Colour</label></th><td><select>
        <option value="">Choose an option</option><option value="b">Blue</option></select>
        <a class="reset_variations">Clear</a></td></tr></table>
      <div class="pwgc-field-container"><label class="pwgc-label">To</label>
        <div class="pwgc-subtitle">One or more</div></div>`
    expect(linesOf((await product({ form: asked })).details).slice(2)).toEqual([
      'Details needed with your order',
      'Where did you book? Email, PhoneSo I can find it',
      'Delivery: By post (+€4.00), Pick up',
      'Email your picture',
      'Colour: Blue',
      'ToOne or more',
    ])
  })

  it('keeps the description and reviews for under the pictures', async () => {
    const tabs = `<div class="woocommerce-Tabs-panel" id="tab-description"><h2>Description</h2>
        <p>&nbsp;</p><p>Very nice</p><ul></ul></div>
      <div class="woocommerce-Tabs-panel" id="tab-reviews"><h2 class="woocommerce-Reviews-title">1
        review for <span>A cake</span></h2><ol><li class="review"><img src="x">
        <div class="star-rating">Rated <strong>5</strong> out of 5</div><p class="meta">
        <strong>Ann </strong><em>(verified owner)</em> <span>–</span> <time>May 1, 2025</time></p>
        <div class="description"><p>Lovely</p></div></li></ol>
        <p class="woocommerce-verification-required">Only logged in customers</p></div>`
    expect(linesOf((await product({ tabs })).moreDetails)).toEqual([
      'Description',
      'Very nice',
      '1 review for A cake',
      'Ann (verified owner) – May 1, 2025Rated 5 out of 5',
      'Lovely',
    ])
  })

  it('stops on anything else a visitor sees', async () => {
    for (const parts of [
      { more: '<p>Ends soon</p>' },
      { form: '<p>Ends soon</p>' },
      { tabs: '<div class="woocommerce-Tabs-panel" id="tab-more"><p>Ends soon</p></div>' },
    ]) {
      await expect(product(parts)).rejects.toThrow(/Cannot store.*Ends soon/)
    }
  })

  it("leaves out pictures of other people's characters, and photos from Unsplash", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const data = await product({
      pictures:
        picture('2025/03/WhatsApp-Image-2025-02-04-at-21.08.06') +
        picture('2025/05/someone-abc-unsplash'),
    })
    expect(data.image).toBeUndefined()
    expect(data.gallery).toBeUndefined()
  })

  it('leads old download addresses to their products', () => {
    const at = 'https://sugarcoatedbylisa.ie'
    expect(localHref(`${at}/downloads/back-to-school-recipes/`)).toBe(
      '/product/bake-ahead-freeze-lunchbox-treats-recipe-pack/',
    )
    expect(localHref(`${at}/downloads/unknown/`)).toBe('/downloads/unknown/')
  })
})
