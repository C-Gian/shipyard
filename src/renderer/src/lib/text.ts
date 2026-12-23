/** Keeps a name with hyphens on one line, without changing how it looks. */
export function unbroken(name: string): string {
  return name.replaceAll('-', '-\u2060')
}
