import { and, eq, gt, isNull } from 'drizzle-orm';
import { type Tx, withOrg } from '@/db/client';
import { accessLinks, lettings } from '@/db/schema';
import { hashToken, resolveAccessLink } from '@/server/access/links';
import { UserFacingError } from '@/server/errors';

declare const visitBrand: unique symbol;

/** A landlord on their own link to choose who is offered their home. Only the link makes one. */
export interface LandlordVisit {
  readonly organisationId: string;
  readonly lettingId: string;
  readonly landlordId: string;
  readonly tokenHash: string;
  readonly [visitBrand]: true;
}

/** Who is visiting, from the token in the address. Null for any link that isn't a choice link. */
export async function landlordVisitFrom(token: string): Promise<LandlordVisit | null> {
  const link = await resolveAccessLink(token, 'landlord_choice');
  if (!link) return null;
  const [home] = await withOrg(link.organisationId, (tx) =>
    tx
      .select({ landlordId: lettings.landlordId })
      .from(lettings)
      .where(eq(lettings.id, link.subjectId)),
  );
  if (!home?.landlordId) return null;
  return {
    organisationId: link.organisationId,
    lettingId: link.subjectId,
    landlordId: home.landlordId,
    tokenHash: hashToken(token),
  } as LandlordVisit;
}

/** Refuses unless the link still works and the home is still this landlord's. */
export async function assertStillTheirs(tx: Tx, visit: LandlordVisit): Promise<void> {
  const [home] = await tx
    .select({ landlordId: lettings.landlordId })
    .from(lettings)
    .where(eq(lettings.id, visit.lettingId))
    .for('update');
  const [link] = await tx
    .select({ id: accessLinks.id })
    .from(accessLinks)
    .where(
      and(
        eq(accessLinks.tokenHash, visit.tokenHash),
        eq(accessLinks.purpose, 'landlord_choice'),
        eq(accessLinks.subjectId, visit.lettingId),
        isNull(accessLinks.revokedAt),
        gt(accessLinks.expiresAt, new Date()),
      ),
    )
    .for('update');
  if (!link || home?.landlordId !== visit.landlordId) {
    throw new UserFacingError('This link has stopped working. Ask your agent for a new one.');
  }
}
