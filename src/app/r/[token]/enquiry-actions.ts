'use server';

import { revalidatePath } from 'next/cache';
import { askFromPage, askToView, type PageAnswer } from '@/server/answering/page';

/** "Ask to view", on a renter's own page. Asked twice, the first stands. */
export async function askToViewAction(token: string): Promise<void> {
  await askToView(String(token));
  revalidatePath(`/r/${token}`);
}

/** A question typed on a renter's own page, answered there and then or passed on. */
export async function askAction(token: string, question: string): Promise<PageAnswer> {
  const answer = await askFromPage(String(token), String(question));
  revalidatePath(`/r/${token}`);
  return answer;
}
