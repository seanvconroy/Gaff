'use server';

import { redirect } from 'next/navigation';
import { searchFromWords } from '@/server/search/search';

/**
 * UX-SR-3: the search box. The words become the search's address and are let go: they are not
 * stored, logged or put in the address (UX-SR-11, UX-SR-12).
 */
export async function searchWords(formData: FormData): Promise<void> {
  const { href } = await searchFromWords({
    words: formData.get('words') ?? '',
    rent: formData.get('rent') ?? undefined,
    place: formData.get('place') || undefined,
    // Q88: the search the box was on: a place typed alone keeps the rest of it.
    current: formData.get('current') || undefined,
  });
  // Keep the presentation outside the sentence reader and its validated search values.
  if (formData.get('view') === 'map') {
    redirect(href + (href.includes('?') ? '&' : '?') + 'view=map');
  }
  redirect(href);
}
