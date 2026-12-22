/** The part of jsdom the importer uses; the package has no types of its own. */
declare module 'jsdom' {
  export class JSDOM {
    constructor(html: string)
    window: { document: Document }
  }
}
