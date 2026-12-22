type TextStyle = {
  size?: string | null
  font?: string | null
  colour?: string | null
  align?: string | null
}

/** Class names for the preset text styles. An empty choice means the usual one. */
export const textClass = (style: TextStyle, font: 'body' | 'heading') =>
  [
    `size-${style.size || 'normal'}`,
    `font-${style.font || font}`,
    `colour-${style.colour || 'default'}`,
    `align-${style.align || 'left'}`,
  ].join(' ')
