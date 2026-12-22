type Rule = { selector: string; declarations: Map<string, string> }

/** Which part of an element a rule is about. */
export type Part =
  | 'self'
  | 'inner'
  | 'title'
  | 'iconTitle'
  | 'icon'
  | 'listText'
  | 'image'
  | 'button'
  | 'contents'
  | 'columns'

const parts: Record<Part, RegExp> = {
  // The element, or the wrapper that holds its contents.
  self: /^(:not\([^)]*\)|\[[^\]]*\]|\.elementor-(section|column|widget|element))*(\s*>\s*\.elementor-(element-populated|widget-wrap)(\.elementor-element-populated)?)?$/,
  inner: /^\s*>\s*\.elementor-container$/,
  title: /\.elementor-heading-title$/,
  iconTitle: /\s\.elementor-icon-box-title$/,
  icon: /\s\.elementor-icon svg$/,
  listText: /\s\.elementor-icon-list-text$/,
  image: /\simg$/,
  button: /\s\.elementor-button$/,
  /** The wrapper that holds what is in a widget. */
  contents: /^\s*>\s*\.elementor-widget-container$/,
  /** All columns of a section at once. */
  columns: /^\s*>\s*\.elementor-container\s*>\s*\.elementor-column\s*>\s*\.elementor-widget-wrap$/,
}

/** The live page's own styles, looked up by element. */
export type Styles = {
  /** For the computer layout. */
  get(id: string, property: string, part?: Part): string | undefined
  /** Only what is different on phones. */
  phone(id: string, property: string, part?: Part): string | undefined
}

export function parseStyles(css: string): Styles {
  const phoneCss: string[] = []
  const wideCss: string[] = []
  const rules: Rule[] = []
  const variables = new Map<string, string>()

  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  // Blocks such as @media hold rules of their own and are skipped whole.
  for (let at = 0; at < text.length;) {
    const open = text.indexOf('{', at)
    if (open < 0) break
    const selector = text.slice(at, open).trim()
    let end = open + 1
    for (let depth = 1; end < text.length && depth > 0; end++) {
      if (text[end] === '{') depth++
      if (text[end] === '}') depth--
    }
    at = end
    if (selector.startsWith('@')) {
      if (/max-width:\s*767px/.test(selector)) phoneCss.push(text.slice(open + 1, end - 1))
      // Everything but phones, so also the computer layout.
      if (/^@media\s*\(min-width:\s*768px\)$/.test(selector)) {
        wideCss.push(text.slice(open + 1, end - 1))
      }
      continue
    }

    const declarations = new Map<string, string>()
    // Not at a semicolon inside brackets: addresses can hold one.
    for (const line of text.slice(open + 1, end - 1).split(/;(?![^(]*\))/)) {
      const colon = line.indexOf(':')
      if (colon < 0) continue
      const name = line.slice(0, colon).trim()
      const value = line.slice(colon + 1).trim()
      declarations.set(name, value)
      if (name.startsWith('--e-global-')) variables.set(name, value)
    }
    for (const one of selector.split(/,(?![^(]*\))/)) {
      rules.push({ selector: one.trim(), declarations })
    }
  }

  const wide = wideCss.length ? parseStyles(wideCss.join('\n')) : undefined

  return {
    get(id, property, part = 'self') {
      const own = wide?.get(id, property, part)
      if (own !== undefined) return own
      let found: string | undefined
      for (const { selector, declarations } of rules) {
        const [, tail] = selector.split(new RegExp(`\\.elementor-element-${id}(?![\\w-])`))
        if (tail === undefined || !parts[part].test(tail)) continue
        found = declarations.get(property) ?? found
      }
      const variable = found && /^var\(\s*(--[\w-]+)\s*\)/.exec(found)
      return variable ? variables.get(variable[1]) : found
    },
    phone(id, property, part) {
      return phoneCss.length ? parseStyles(phoneCss.join('\n')).get(id, property, part) : undefined
    },
  }
}

/** A length in pixels at 1280px wide. */
export function pixels(value: string | undefined): number {
  const [, number, unit] = /^(-?[\d.]+)(px|em|rem|%|vw)?$/.exec(value ?? '') ?? []
  if (!number) return 0
  const scale = { px: 1, em: 16, rem: 16, '%': 12.8, vw: 12.8 }[unit ?? 'px'] ?? 1
  return Number(number) * scale
}

/** The four sides of a margin or padding: top, right, bottom, left. */
export function sides(value: string | undefined): number[] {
  const [top = 0, right = top, bottom = top, left = right] = (value ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map(pixels)
  return [top, right, bottom, left]
}
