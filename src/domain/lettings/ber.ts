/**
 * UX-LS-8, Q89: the band of the energy rating scale a home's BER is in, for its badge's colour:
 * "C2" is in band C. A home that needs no BER is `exempt`. Null: not a rating.
 */
export const berBandLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
export type BerBand = (typeof berBandLetters)[number] | 'exempt';

export function berBandOf(rating: string | null): BerBand | null {
  const text = (rating ?? '').trim().toLowerCase();
  if (!text) return null;
  if (text === 'exempt') return 'exempt';
  if (text === 'a0') return 'a';
  const letter = text[0] as (typeof berBandLetters)[number];
  return /^[a-g][1-3]?$/.test(text) && berBandLetters.includes(letter) ? letter : null;
}

/** "C2", or "Exempt": what the badge says after "BER". */
export function berWords(rating: string): string {
  return rating.trim().toLowerCase() === 'exempt' ? 'Exempt' : rating.trim().toUpperCase();
}
