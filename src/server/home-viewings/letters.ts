import type { ViewingLetterTo } from '@/copy/templates/viewing-letters';
import { VIEWING_LETTERS_VERSION } from '@/copy/templates/viewing-letters';
import type { Tx } from '@/db/client';
import type { Letter } from '@/domain/messages/letter';
import type { AnsweringHome } from '@/server/answering/home';
import {
  applicationIn,
  letterParts,
  queueLetter,
  type LetterKind,
} from '@/server/answering/letters';

/** One of the viewing emails to one renter, in the caller's transaction. */
export async function sendViewingLetterIn(
  tx: Tx,
  input: {
    home: AnsweringHome;
    applicationId: string;
    kind: LetterKind;
    bookingId?: string;
    sendAt?: Date;
    write: (to: ViewingLetterTo) => { subject: string; letter: Letter };
  },
): Promise<void> {
  const application = await applicationIn(tx, input.applicationId);
  if (!application) return;
  await queueLetter(tx, application, {
    kind: input.kind,
    templateKey: `${input.kind}@${VIEWING_LETTERS_VERSION}`,
    author: 'template',
    bookingId: input.bookingId,
    sendAt: input.sendAt,
    written: input.write(await letterParts(tx, input.home, application)),
  });
}
