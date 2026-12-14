/**
 * Where a place is, without what kind of place it is, as a chip and a suggestion say it:
 * "Area in Cork city" → "Cork city"; "Townland near Malahide, County Dublin" → "Malahide,
 * Co. Dublin". On its own, with no list of places behind it, so the browser can carry it.
 */
export function contextWords(context: string): string {
  return context
    .replace(/^(?:area|village|town|city|townland|suburb) (?:in|near) /i, '')
    .replace(/\bCounty (?=[A-Z])/g, 'Co. ');
}
