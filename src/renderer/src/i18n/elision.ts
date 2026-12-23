const elided: Record<string, string> = { il: 'l’', al: 'all’', del: 'dell’', dal: 'dall’' }

/** Italian says "l’8 marzo" and "dell’11 marzo", not "il 8" and "del 11". */
export function elideDates(text: string): string {
  return text.replace(/\b(il|al|del|dal) (?=(?:8|11) [a-z]{3})/g, (whole, article: string) => elided[article] ?? whole)
}
