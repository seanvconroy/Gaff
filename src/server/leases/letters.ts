import { and, eq } from 'drizzle-orm';
import { landlordLeaseLetter, LEASE_LETTERS_VERSION } from '@/copy/templates/lease-letters';
import type { Tx } from '@/db/client';
import { homeLandlords } from '@/db/schema';
import { letterText } from '@/domain/messages/letter';
import type { AnsweringHome } from '@/server/answering/home';
import { linkTo } from '@/server/applying/letters';
import { queueMessage } from '@/server/messages/outbox';
import type { LeaseSigner } from './state';

/** To each landlord who signs it themselves: their turn, or that everyone has. */
export async function sendLandlordLeaseLettersIn(
  tx: Tx,
  home: AnsweringHome,
  signers: readonly LeaseSigner[],
  why: 'turn' | 'reminder' | 'signed',
): Promise<void> {
  const renters = signers.filter((each) => each.party === 'renter').map((each) => each.name);
  for (const signer of signers) {
    if (signer.party !== 'landlord' || !signer.landlordId) continue;
    if (why !== 'signed' && signer.signedAt) continue;
    const [theirs] = await tx
      .select({ id: homeLandlords.id })
      .from(homeLandlords)
      .where(
        and(eq(homeLandlords.lettingId, home.id), eq(homeLandlords.landlordId, signer.landlordId)),
      );
    if (!theirs) continue;
    const { subject, letter } = landlordLeaseLetter({
      landlordName: signer.name,
      from: home.from,
      home: home.home,
      renters,
      why,
      pageUrl: await linkTo(tx, {
        organisationId: home.organisationId,
        purpose: 'landlord_choice',
        subjectId: theirs.id,
      }),
    });
    await queueMessage(tx, {
      organisationId: home.organisationId,
      lettingId: home.id,
      applicationId: null,
      kind: 'lease_turn',
      author: 'template',
      templateKey: `lease_turn@${LEASE_LETTERS_VERSION}`,
      toAddress: signer.email,
      subject,
      body: letterText(letter),
      letter,
    });
  }
}
