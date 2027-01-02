import { APPLYING_LETTERS_VERSION, landlordLetter } from '@/copy/templates/applying-letters';
import type { ViewingLetterTo, Written } from '@/copy/templates/viewing-letters';
import { eq } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { homeLandlords, landlords } from '@/db/schema';
import { letterText } from '@/domain/messages/letter';
import { env } from '@/lib/env';
import { createAccessLink } from '@/server/access/links';
import { type AnsweringHome, shownToIn } from '@/server/answering/home';
import {
  applicationIn,
  letterParts,
  queueLetter,
  type LetterKind,
} from '@/server/answering/letters';
import { householdOf } from '@/server/household/household';
import { queueMessage } from '@/server/messages/outbox';

export const linkTo = async (
  tx: Tx,
  input: {
    organisationId: string;
    purpose: 'household_member' | 'landlord_choice';
    subjectId: string;
  },
) =>
  new URL(
    `/${input.purpose === 'landlord_choice' ? 'l' : 'r'}/${await createAccessLink(tx, input)}`,
    env().APP_URL,
  ).toString();

/** One email about an application to whoever made it, and the same to each adult with them. */
export async function sendApplyingLetterIn(
  tx: Tx,
  input: {
    home: AnsweringHome;
    applicationId: string;
    kind: LetterKind;
    to?: 'everyone' | 'applicant' | { memberId: string };
    /** The wording's version, for letters from another step. */
    version?: string;
    write: (to: ViewingLetterTo) => Written;
  },
): Promise<void> {
  const application = await applicationIn(tx, input.applicationId);
  if (!application) return;
  const to = input.to ?? 'everyone';
  const shared = {
    kind: input.kind,
    templateKey: `${input.kind}@${input.version ?? APPLYING_LETTERS_VERSION}`,
    author: 'template' as const,
  };
  if (typeof to === 'string') {
    const parts = await letterParts(tx, input.home, application);
    await queueLetter(tx, application, { ...shared, written: input.write(parts) });
  }
  if (to === 'applicant') return;
  for (const member of await householdOf(tx, application.id)) {
    if (typeof to === 'object' && to.memberId !== member.id) continue;
    const written = input.write({
      renterName: member.fullName,
      from: input.home.from,
      home: await shownToIn(tx, input.home, application.id),
      source: 'gaff',
      pageUrl: await linkTo(tx, {
        organisationId: application.organisationId,
        purpose: 'household_member',
        subjectId: member.id,
      }),
    });
    await queueLetter(tx, { ...application, email: member.email }, { ...shared, written });
  }
}

/** To each owner of a home, with a link of their own to choose from. */
export async function sendLandlordLettersIn(
  tx: Tx,
  home: AnsweringHome,
  applied: number,
  why: 'first' | 'more' | 'again',
): Promise<number> {
  const owners = await tx
    .select({ id: homeLandlords.id, name: landlords.name, email: landlords.email })
    .from(homeLandlords)
    .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
    .where(eq(homeLandlords.lettingId, home.id));
  for (const owner of owners) {
    const { subject, letter } = landlordLetter({
      landlordName: owner.name,
      from: home.from,
      home: home.home,
      applied,
      why,
      pageUrl: await linkTo(tx, {
        organisationId: home.organisationId,
        purpose: 'landlord_choice',
        subjectId: owner.id,
      }),
    });
    await queueMessage(tx, {
      organisationId: home.organisationId,
      lettingId: home.id,
      applicationId: null,
      kind: 'landlord_choice',
      author: 'template',
      templateKey: `landlord_choice@${APPLYING_LETTERS_VERSION}`,
      toAddress: owner.email,
      subject,
      body: letterText(letter),
      letter,
    });
  }
  return owners.length;
}
