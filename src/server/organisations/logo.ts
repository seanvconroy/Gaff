import { eq } from 'drizzle-orm';
import { photoStore } from '@/adapters/photos';
import { withOrg } from '@/db/client';
import { organisations } from '@/db/schema';
import { photoKey } from '@/domain/lettings/photos';
import { mayHaveLogo } from '@/domain/organisations/logo';
import type { PhotoStore } from '@/ports/photo-store';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { requirePermission } from '@/server/team/permissions';
import { type LogoProblem, prepareLogo } from './logo-pipeline';

/**
 * Q86, Q87: the logo renters see beside an agency's homes. One picture, made again from what
 * was sent (`prepareLogo`) and kept in the photo store under a key that names nobody; the old
 * one is removed. Only an admin sets it, and never a private landlord. The event says only that
 * a logo was given or removed.
 */
export const NO_LOGO_FOR_OWN_HOMES = 'A logo is for agencies and landlords’ teams.';

export async function setListerLogo(
  member: Member,
  file: Buffer | null,
  store: PhotoStore = photoStore(),
): Promise<{ ok: true } | { ok: false; problem: LogoProblem }> {
  await requirePermission(member, 'change_settings');
  if (!mayHaveLogo(member.organisationKind)) throw new UserFacingError(NO_LOGO_FOR_OWN_HOMES);
  let key: string | null = null;
  if (file) {
    const prepared = await prepareLogo(file);
    if (!prepared.ok) return prepared;
    key = photoKey(member.organisationId, crypto.randomUUID(), 'image/png');
    await store.put(key, { bytes: prepared.bytes, contentType: 'image/png' });
  }
  const old = await withOrg(member.organisationId, async (tx) => {
    const [organisation] = await tx
      .select({ logoKey: organisations.logoKey })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId))
      .for('update');
    if (!organisation) throw new Error('The organisation is gone');
    if (organisation.logoKey === key) return null;
    await tx
      .update(organisations)
      .set({ logoKey: key })
      .where(eq(organisations.id, member.organisationId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'organisation.logo_set',
      data: { given: key !== null },
    });
    return organisation.logoKey;
  });
  if (old) await store.remove([old]);
  return { ok: true };
}
