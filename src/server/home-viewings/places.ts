import { eq } from 'drizzle-orm';
import {
  didYouComeLetter,
  invitationLetter,
  pickReminderLetter,
} from '@/copy/templates/viewing-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications } from '@/db/schema';
import { movePlaces, timesFor } from '@/domain/viewings/places';
import { answeringHomeIn } from '@/server/answering/home';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';
import { sendViewingLetterIn } from './letters';
import { lockHomeIn, openDays, viewingsIn } from './state';

/**
 * Moves a home's viewing places on (`movePlaces`): the next in line is invited to each free one,
 * whoever hasn't picked a time is reminded once, and the morning after anyone nobody has marked
 * is asked if they came. Called whenever something changes, and by a job at the next moment
 * something is due. Who may view was a person's decision; this only keeps to its order.
 *
 * The caller holds the home's row (`lockHomeIn`). `moved` is who had a viewing that has just
 * been moved, and when it was.
 */
export async function movePlacesIn(
  tx: Tx,
  lettingId: string,
  now: Date,
  moved: ReadonlyMap<string, Date> = new Map(),
): Promise<void> {
  const home = await answeringHomeIn(tx, lettingId);
  // Switched off, they're looking after it themselves. Switched on again, it carries on.
  if (!home || home.answering !== 'on' || !home.mayWrite) return;
  const { people, times, booked } = await viewingsIn(tx, lettingId);
  const moves = movePlaces(people, times, now);
  const daysFor = (id: string) => {
    const person = people.find((each) => each.id === id)!;
    const theirs = new Set(timesFor(person, times, now).map((time) => time.id));
    return openDays(
      times.filter((time) => theirs.has(time.id)),
      now,
    );
  };
  for (const { id, kept } of moves.invite) {
    await tx
      .update(applications)
      .set({
        status: 'invited',
        viewingHeldUntil: kept?.heldUntil ?? null,
        viewingRemindAt: kept?.remindAt ?? null,
      })
      .where(eq(applications.id, id));
    await sendViewingLetterIn(tx, {
      home,
      applicationId: id,
      kind: 'invitation',
      write: (to) => invitationLetter(to, daysFor(id), now, moved.get(id) ?? null),
    });
  }
  const othersWait = people.some(
    (person) =>
      person.status === 'waitlisted' &&
      !person.cantMakeAt &&
      !moves.invite.some((each) => each.id === person.id),
  );
  for (const id of moves.remind) {
    await tx.update(applications).set({ viewingRemindAt: null }).where(eq(applications.id, id));
    await sendViewingLetterIn(tx, {
      home,
      applicationId: id,
      kind: 'pick_reminder',
      write: (to) => pickReminderLetter(to, othersWait, daysFor(id), now),
    });
  }
  for (const id of moves.ask) {
    await tx.update(applications).set({ viewingRemindAt: null }).where(eq(applications.id, id));
    const place = booked.find((each) => each.applicationId === id && each.status === 'booked');
    if (!place || place.endsAt > now) continue;
    await sendViewingLetterIn(tx, {
      home,
      applicationId: id,
      kind: 'did_you_come',
      write: (to) => didYouComeLetter(to, place.startsAt, now),
    });
  }
  if (moves.invite.length > 0) {
    await recordEvent(tx, {
      organisationId: home.organisationId,
      lettingId,
      actor: { type: 'system' },
      type: 'viewings.places_offered',
      subject: { type: 'letting', id: lettingId },
      data: { offered: moves.invite.length },
    });
  }
  if (moves.lookAgainAt) {
    await enqueue(
      tx,
      'move_places',
      { organisationId: home.organisationId, lettingId },
      { runAt: moves.lookAgainAt, jobKey: `places:${lettingId}` },
    );
  }
}

/** The background job, at the moment something is due. */
export async function movePlacesAt(
  job: { organisationId: string; lettingId: string },
  now = new Date(),
): Promise<void> {
  await withOrg(job.organisationId, async (tx) => {
    await lockHomeIn(tx, job.lettingId);
    await movePlacesIn(tx, job.lettingId, now);
  });
}
