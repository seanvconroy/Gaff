import { and, eq, gt, isNull } from 'drizzle-orm';
import { type Tx, withOrg } from '@/db/client';
import { accessLinks, homeLandlords } from '@/db/schema';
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
      .select({ lettingId: homeLandlords.lettingId, landlordId: homeLandlords.landlordId })
      .from(homeLandlords)
      .where(eq(homeLandlords.id, link.subjectId)),
  );
  if (!home) return null;
  return {
    organisationId: link.organisationId,
    lettingId: home.lettingId,
    landlordId: home.landlordId,
    tokenHash: hashToken(token),
  } as LandlordVisit;
}

/** Refuses unless the link still works and the home is still this landlord's. */
export async function assertStillTheirs(tx: Tx, visit: LandlordVisit): Promise<void> {
  const [home] = await tx
    .select({ id: homeLandlords.id })
    .from(homeLandlords)
    .where(
      and(
        eq(homeLandlords.lettingId, visit.lettingId),
        eq(homeLandlords.landlordId, visit.landlordId),
      ),
    )
    .for('update');
  const [link] = await tx
    .select({ id: accessLinks.id })
    .from(accessLinks)
    .where(
      and(
        eq(accessLinks.tokenHash, visit.tokenHash),
        eq(accessLinks.purpose, 'landlord_choice'),
        eq(accessLinks.subjectId, home?.id ?? visit.lettingId),
        isNull(accessLinks.revokedAt),
        gt(accessLinks.expiresAt, new Date()),
      ),
    )
    .for('update');
  if (!link || !home) {
    throw new UserFacingError('This link has stopped working. Ask your agent for a new one.');
  }
}
