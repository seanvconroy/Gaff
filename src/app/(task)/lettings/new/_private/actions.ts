'use server';
import { redirect } from 'next/navigation';

import { requireMember } from '@/server/auth/member';
import { settlePersonIdentity } from '@/server/identity/provider-results';
import { startPersonCheck } from '@/server/identity/person-checks';
import { goLiveGateFor } from '@/server/lettings/go-live';
import { draftDescription } from '@/server/lettings/drafted-description';
import { persistPrivate, privateDraftMedia } from '@/server/lettings/private-listing';
import { loadHome } from '@/server/lettings/drafts';
import { pinFor } from '@/server/lettings/location';
import { UserFacingError } from '@/server/errors';
import type { Listing } from '@/domain/lettings/private-listing';
import { homeHref } from '@/domain/homes/home-page';
import { env } from '@/lib/env';
import { memberOrBecomeOne } from '../../_flow/actions';

export async function savePrivate(id: string | null, values: Listing) {
  const member = id ? await requireMember() : await memberOrBecomeOne();
  return persistPrivate(member, id, values);
}
export async function suggestDescription(id: string, text: string, photos: string[]) {
  return draftDescription(await requireMember(), id, {}, new Date(), { text, photos });
}
export async function initialPin(id: string) {
  // pinFor already finds nearby streets. Keep their geometry available for the test site's
  // fallback, without enabling the illustrative map in production (ADR-0021).
  return pinFor(await requireMember(), id, { streets: env().GAFF_ENV !== 'production' });
}
export async function finishListing(id: string) {
  const member = await requireMember();
  const home = await loadHome(member, id);
  if (!home?.answers.privateListing || member.organisationKind !== 'private_landlord')
    return { error: 'Reopen your draft from Lettings.' };
  await settlePersonIdentity(member.userId);
  const { gate } = await goLiveGateFor(member);
  if (!gate.open) {
    if (gate.reason !== 'identity_needed')
      return { error: 'Check your account before publishing.' };
    const back = '/lettings/new?draft=' + encodeURIComponent(id);
    const check = await startPersonCheck(member.userId, 'go_live', back);
    if ('redirectUrl' in check) redirect(check.redirectUrl);
    if (check.problem !== 'done')
      return {
        error:
          check.problem === 'no_attempts_left'
            ? 'Please contact support to finish verification.'
            : 'Verification is unavailable. Your draft is saved.',
      };
  }
  try {
    const result = await persistPrivate(member, id, home.answers.privateListing, true);
    if ('ref' in result && typeof result.ref === 'string') {
      return { href: homeHref(result.ref) };
    }
  } catch (e) {
    if (e instanceof UserFacingError) return { error: e.message };
    throw e;
  }
  return { error: 'Reopen this draft to publish it.' };
}

export async function draftPhotos(id: string) {
  const home = await privateDraftMedia(await requireMember(), id);
  if (!home) throw new UserFacingError('This draft is no longer available.');
  return home.photos;
}
