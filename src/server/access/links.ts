import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { withSystem, type Tx } from '@/db/client';
import { accessLinks, type LinkPurpose } from '@/db/schema';

/** Links last long enough for any letting; they're revoked when it closes (R26). */
const LINK_DAYS = 120;

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Creates a private link (ADR-0013): a 256-bit random token, of which only a hash is kept.
 * Returns the token, to be put in the URL. Runs in the caller's transaction.
 */
export async function createAccessLink(
  tx: Tx,
  input: { organisationId: string; purpose: LinkPurpose; subjectId: string },
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await tx.insert(accessLinks).values({
    organisationId: input.organisationId,
    purpose: input.purpose,
    subjectId: input.subjectId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000),
  });
  return token;
}

/** Ends every link that opens this, such as a referee's once somebody else is asked instead. */
export async function endAccessLinks(
  tx: Tx,
  input: { purpose: LinkPurpose; subjectId: string },
): Promise<void> {
  await tx
    .update(accessLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(accessLinks.purpose, input.purpose),
        eq(accessLinks.subjectId, input.subjectId),
        isNull(accessLinks.revokedAt),
      ),
    );
}

/**
 * UX-AV-6: a private link's token made ahead of what it will open, for an enquiry that waits
 * for its renter to open it. Only the hash is kept; `adoptAccessLink` gives it its subject.
 */
export function newLinkToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

/** A link made with `newLinkToken`, now opening its subject. Runs in the caller's transaction. */
export async function adoptAccessLink(
  tx: Tx,
  input: { organisationId: string; purpose: LinkPurpose; subjectId: string; tokenHash: string },
): Promise<void> {
  await tx.insert(accessLinks).values({
    organisationId: input.organisationId,
    purpose: input.purpose,
    subjectId: input.subjectId,
    tokenHash: input.tokenHash,
    expiresAt: new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000),
  });
}

/**
 * Finds the organisation and subject behind a private link, if it's valid. The visitor has
 * no account, so this one lookup runs across organisations; everything after it is scoped.
 */
export async function resolveAccessLink(
  token: string,
  purpose: LinkPurpose,
): Promise<{ organisationId: string; subjectId: string } | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return withSystem(async (tx) => {
    const [link] = await tx
      .update(accessLinks)
      .set({ lastUsedAt: new Date() })
      .where(
        and(
          eq(accessLinks.tokenHash, hashToken(token)),
          eq(accessLinks.purpose, purpose),
          isNull(accessLinks.revokedAt),
          gt(accessLinks.expiresAt, new Date()),
        ),
      )
      .returning({ organisationId: accessLinks.organisationId, subjectId: accessLinks.subjectId });
    return link ?? null;
  });
}
