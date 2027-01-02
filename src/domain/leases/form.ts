import { z } from 'zod';
import { isValidIban, normaliseIban } from '@/domain/tenancy/payment';
import type { LeaseTerms } from './lease';
import { type LastRent, type LastEnding, lastEndings } from './rent';

/** An amount as people type it: "2150", "2,150", "€2,150.50". In cents, or null. */
export function amountTyped(text: string): number | null {
  const tidy = text.replace(/[€,\s]/g, '');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(tidy)) return null;
  return Math.round(Number(tidy) * 100);
}

const dateSchema = z.iso.date();
export const isDate = (text: string) => dateSchema.safeParse(text).success;

export interface LeaseForm {
  terms: LeaseTerms;
  last: LastRent;
  ending: LastEnding | null;
  /** Where the rent goes, the first time somebody is asked. */
  account: { name: string; iban: string } | null;
}

export interface LeaseFormContext {
  today: string;
  /** What the advert asked. The rent can be lower, never higher: nobody is asked to outbid. */
  advertCents: number | null;
  needsAccount: boolean;
}

/** What "Send the lease" was pressed with, or the field to put right and why. */
export function readLeaseForm(
  typed: Record<string, string>,
  { today, advertCents, needsAccount }: LeaseFormContext,
): { ok: true; form: LeaseForm } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const get = (key: string) => typed[key]?.trim() ?? '';
  const rentCents = amountTyped(get('rent'));
  if (!rentCents) errors.rent = 'Enter the rent for a month, like 1,850.';
  else if (advertCents !== null && rentCents > advertCents) {
    errors.rent = 'It can’t be more than the advert said.';
  }
  const depositCents = amountTyped(get('deposit'));
  if (depositCents === null) errors.deposit = 'Enter the deposit, like 1,850.';
  else if (rentCents && depositCents > rentCents) {
    errors.deposit = 'It can’t be more than one month’s rent.';
  }
  const bookingCents = get('booking') === '' ? 0 : amountTyped(get('booking'));
  if (bookingCents === null) errors.booking = 'Enter an amount, like 500, or leave it blank.';
  else if (rentCents && depositCents !== null && bookingCents > rentCents + depositCents) {
    errors.booking = 'That’s more than they have to pay.';
  }
  const startDate = get('start');
  if (!isDate(startDate)) errors.start = 'Choose the day it starts.';
  else if (startDate < today) errors.start = 'Choose a day from today on.';
  const months = Number(get('months'));
  if (!Number.isInteger(months) || months < 1 || months > 60) errors.months = 'Choose how long.';

  let last: LastRent = null;
  if (get('notLet') !== 'yes') {
    const lastCents = amountTyped(get('lastRent'));
    const setOn = get('lastSetOn');
    if (!lastCents) errors.lastRent = 'Enter what they paid a month, like 1,850.';
    if (!isDate(setOn)) errors.lastSetOn = 'Choose the day it was set. A rough date will do.';
    else if (setOn > today) errors.lastSetOn = 'Choose a day that’s been.';
    if (lastCents && isDate(setOn)) last = { rentCents: lastCents, setOn };
  }
  const ending = lastEndings.find((each) => each === get('ending')) ?? null;

  let account: LeaseForm['account'] = null;
  if (needsAccount) {
    const name = get('accountName');
    const iban = get('iban');
    if (!name) errors.accountName = 'Enter the name on the account.';
    if (!isValidIban(iban)) errors.iban = 'Check that against your bank’s details.';
    account = { name: name.slice(0, 80), iban: normaliseIban(iban) };
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    form: {
      terms: {
        rentCents: rentCents!,
        depositCents: depositCents!,
        startDate,
        months,
        bookingCents: bookingCents!,
      },
      last,
      ending,
      account,
    },
  };
}
