import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { photoStore } from '@/adapters/photos';
import { db, withOrg } from '@/db/client';
import { events, lettings, organisations } from '@/db/schema';
import { acceptInvites } from '@/server/accounts/invites';
import { inviteColleagues } from '@/server/team/team';
import { findMember } from '@/server/auth/member';
import { publicHomePage, publicHomes } from '@/server/homes/public-homes';
import { addPhoto } from '@/server/lettings/photos';
import { NO_LOGO_FOR_OWN_HOMES, setListerLogo } from '@/server/organisations/logo';
import { liveHomesOnGaff } from '@/server/search/homes';
import { aPng } from '../fixtures/photos';
import { aLiveLetting, createTestMember, createTestPerson, type Member } from './helpers';

/**
 * UX-LS-16, Q86, Q87: an agency's logo, kept on its organisation and drawn beside its homes: on
 * their cards, their pages and its developments'. A private landlord is a person: none.
 */

async function logoKeyOf(member: Member): Promise<string | null> {
  const [row] = await db()
    .select({ logoKey: organisations.logoKey })
    .from(organisations)
    .where(eq(organisations.id, member.organisationId));
  return row!.logoKey;
}

async function aHomeOnGaff(member: Member): Promise<string> {
  const { lettingId } = await aLiveLetting(member);
  await addPhoto(member, lettingId, aPng([36, 99, 168]));
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx.select({ ref: lettings.publicRef }).from(lettings).where(eq(lettings.id, lettingId)),
  );
  return row!.ref;
}

describe('UX-LS-16: an agency’s logo', () => {
  it('UX-LS-16: an admin gives it; it is made again, kept under a key that names nobody, and logged without the picture', async () => {
    const admin = await createTestMember();
    expect(await setListerLogo(admin, aPng([15, 61, 62], { text: 'Made by somebody' }))).toEqual({
      ok: true,
    });
    const key = await logoKeyOf(admin);
    expect(key).toMatch(/^homes\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/);
    expect(key).not.toContain(admin.organisationName);
    const kept = await photoStore().get(key!);
    expect(kept?.contentType).toBe('image/png');
    // The text the file came with did not survive the pipeline.
    expect(kept!.bytes.includes(Buffer.from('Made by somebody'))).toBe(false);
    const logged = await withOrg(admin.organisationId, (tx) =>
      tx
        .select({ data: events.data })
        .from(events)
        .where(
          and(
            eq(events.organisationId, admin.organisationId),
            eq(events.type, 'organisation.logo_set'),
          ),
        ),
    );
    expect(logged.map((event) => event.data)).toEqual([{ given: true }]);
  });

  it('UX-LS-16: a new logo takes the old one’s place, and the old picture is removed; none removes it', async () => {
    const admin = await createTestMember();
    await setListerLogo(admin, aPng([15, 61, 62]));
    const first = (await logoKeyOf(admin))!;
    await setListerLogo(admin, aPng([180, 67, 44]));
    const second = (await logoKeyOf(admin))!;
    expect(second).not.toBe(first);
    expect(await photoStore().get(first)).toBeNull();
    await setListerLogo(admin, null);
    expect(await logoKeyOf(admin)).toBeNull();
    expect(await photoStore().get(second)).toBeNull();
  });

  it('UX-LS-16: what isn’t a picture is refused, and nothing changes', async () => {
    const admin = await createTestMember();
    expect(await setListerLogo(admin, Buffer.from('not a picture'))).toEqual({
      ok: false,
      problem: 'not_a_picture',
    });
    expect(await logoKeyOf(admin)).toBeNull();
  });

  it('rule 3, UX-LS-7: a private landlord has no logo: nothing on Gaff pictures a person', async () => {
    const landlord = await createTestMember({ kind: 'private_landlord', organisation: 'Mary' });
    await expect(setListerLogo(landlord, aPng([15, 61, 62]))).rejects.toThrow(
      NO_LOGO_FOR_OWN_HOMES,
    );
    expect(await logoKeyOf(landlord)).toBeNull();
  });

  it('UX-LS-16: only an admin changes it', async () => {
    const admin = await createTestMember();
    const person = await createTestPerson({ name: 'Niamh Walsh' });
    await inviteColleagues(admin, { emails: person.email, role: 'negotiator' });
    await acceptInvites(person);
    const negotiator = (await findMember(person.id, admin.organisationId))!;
    await expect(setListerLogo(negotiator, aPng([15, 61, 62]))).rejects.toThrow();
    expect(await logoKeyOf(admin)).toBeNull();
  });

  it('UX-LS-16: is on the agency’s homes, on their pages and in search, named by the agency', async () => {
    const admin = await createTestMember();
    const ref = await aHomeOnGaff(admin);
    expect((await publicHomes({ ref }))[0]!.logo).toBeNull();
    await setListerLogo(admin, aPng([15, 61, 62]));
    const key = (await logoKeyOf(admin))!;
    const logo = { src: `/media/${key}`, name: admin.organisationName };
    const page = await publicHomePage(ref);
    expect(page?.state === 'live' && page.home.logo).toEqual(logo);
    const found = (await liveHomesOnGaff()).find((home) => home.id === ref);
    expect(found?.logo).toEqual(logo);
  });

  it('rule 3: a private landlord’s home carries no logo, whatever is stored', async () => {
    const landlord = await createTestMember({ kind: 'private_landlord', organisation: 'Mary' });
    const ref = await aHomeOnGaff(landlord);
    // Even a key written past the use case is never shown for a person.
    await db()
      .update(organisations)
      .set({
        logoKey:
          'homes/00000000-0000-4000-8000-000000000000/00000000-0000-4000-8000-000000000001.png',
      })
      .where(eq(organisations.id, landlord.organisationId));
    const page = await publicHomePage(ref);
    expect(page?.state === 'live' && page.home.logo).toBeNull();
    expect((await liveHomesOnGaff()).find((home) => home.id === ref)?.logo).toBeNull();
  });
});
