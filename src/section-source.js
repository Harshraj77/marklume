/** The Markdown of one section: from its heading line up to the next heading of the same or higher level. */
export function sectionSource(source, startLine, endLine) {
  return `${source.split(/\r?\n/).slice(startLine, endLine ?? undefined).join('\n').trimEnd()}\n`
}
