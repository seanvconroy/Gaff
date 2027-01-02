import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  applications,
  checks,
  events,
  householdMembers,
  landlords,
  leaseFiles,
  leases,
  lettings,
  messages,
  organisations,
} from '@/db/schema';
import { sealJson } from '@/lib/crypto';
import { irishToday } from '@/lib/format';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { withdraw } from '@/server/applying/apply';
import { chooseHousehold, takeBackOffer } from '@/server/applying/offer';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import {
  addPrintOut,
  handOverKeys,
  jobIsDone,
  savePack,
  setLastRegistration,
} from '@/server/leases/after';
import {
  accountChangedIn,
  confirmMoney,
  moneyNotYet,
  moneyWentBack,
  sayPaid,
  sayRang,
} from '@/server/leases/money';
import { addAuthority, addOwnLease, ownLeaseFor, removeOwnLease } from '@/server/leases/own';
import { landlordLeaseFor, letHomesFor, renterLeaseFor } from '@/server/leases/pages';
import { ConfirmationNeeded, findConfirmation, grantConfirmation } from '@/server/auth/confirm';
import { leaseStartFor, sendLease } from '@/server/leases/send';
import {
  addSignedCopy,
  remindLease,
  sealLease,
  signAsRenter,
  signForHome,
} from '@/server/leases/sign';
import {
  leasePaperForLandlord,
  leasePaperForRenter,
  registrationFor,
  paperForTeam,
  teamLeaseFor,
} from '@/server/leases/view';
import { payslipPdf } from '../fixtures/documents';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, deliverEmail, type Member, queuedJobs } from './helpers';

const DAY = 86_400_000;
const IBAN = 'IE29AIBK93115212345678';
const day = (n: number) => irishToday(new Date(Date.now() + n * DAY));
const aPdf = () => payslipPdf({ name: 'x', date: day(0), netCents: 1, frequency: 'Monthly' });

const DECLAN = { name0: 'Declan Roche', email0: 'declan@example.com', address0: '4 Sea Road' };
const NIAMH = { name1: 'Niamh Roche', email1: 'niamh@example.com', address1: '4 Sea Road' };

describe('From the lease to the keys', () => {
  let member: Member;
  let lettingId: string;
  let applicationId: string;
  let rentCents: number;

  const inHome = <T>(read: Parameters<typeof withOrg<T>>[1]) =>
    withOrg(member.organisationId, read);
  const euro = (cents: number) => String(cents / 100);
  const emailOf = (name: string) =>
    `${name.split(' ')[0]!.toLowerCase().replace('í', 'i')}@example.ie`;

  /** A household that was chosen and whose checks are all back. */
  async function ready(...names: string[]): Promise<string[]> {
    const [lead = 'Ana Silva', ...others] = names;
    const outcome = await deliverEmail(member, daftEnquiryAsSent);
    if (!('applicationId' in outcome)) throw new Error(`not placed: ${outcome.kind}`);
    ({ lettingId, applicationId } = outcome);
    await setAnswering(member, lettingId, 'on');
    await inHome(async (tx) => {
      await tx
        .update(applications)
        .set({
          status: 'applied',
          appliedAt: new Date(),
          fullName: lead,
          email: emailOf(lead),
        })
        .where(eq(applications.id, applicationId));
      for (const fullName of others) {
        await tx.insert(householdMembers).values({
          organisationId: member.organisationId,
          applicationId,
          fullName,
          email: emailOf(fullName),
          emailNormalised: emailOf(fullName),
        });
      }
    });
    await chooseHousehold({ member }, lettingId, { applicationId, shown: [applicationId] });
    await inHome(async (tx) => {
      const mates = await tx.select().from(householdMembers);
      for (const check of await tx.select().from(checks)) {
        const name = mates.find((each) => each.id === check.memberId)?.fullName ?? lead;
        await tx
          .update(checks)
          .set({
            status: check.kind === 'identity' ? 'passed' : 'not_needed',
            resultSealed:
              check.kind === 'identity' ? sealJson({ verifiedName: name.toUpperCase() }) : null,
          })
          .where(eq(checks.id, check.id));
      }
      const [home] = await tx.select().from(lettings).where(eq(lettings.id, lettingId));
      rentCents = home!.monthlyRentCents!;
    });
    return Promise.all(
      (names.length ? names : [lead]).map((name) => linkIn('r', emailOf(name), 'offer')),
    );
  }
  const sentTo = (to: string, kind?: string) =>
    inHome(async (tx) =>
      (
        await tx
          .select()
          .from(messages)
          .where(and(eq(messages.toAddress, to), eq(messages.direction, 'outbound')))
          .orderBy(asc(messages.createdAt), asc(messages.sendAt))
      ).filter((each) => !kind || each.kind === kind),
    );
  async function linkIn(page: 'r' | 'l', to: string, kind: string): Promise<string> {
    const sent = (await sentTo(to, kind)).at(-1);
    return new RegExp(`/${page}/([^\\s/?]+)`).exec(sent?.body ?? '')![1]!;
  }
  const typed = (over: Record<string, string> = {}) => ({
    rent: euro(rentCents),
    deposit: euro(rentCents),
    start: day(20),
    months: '12',
    notLet: 'yes',
    accountName: 'Harbour Client Account',
    iban: IBAN,
    phone: '01 234 5678',
    ...DECLAN,
    ...over,
  });
  /** As whoever is letting the home, who has just confirmed it's them. */
  const send = async (values: Record<string, string>) =>
    sendLease(
      member,
      lettingId,
      values,
      await findConfirmation(
        member.userId,
        'change_payment_account',
        await grantConfirmation(member.userId, 'change_payment_account', 'email_code'),
      ),
    );
  const theLease = async () => {
    const all = await inHome((tx) => tx.select().from(leases).orderBy(asc(leases.createdAt)));
    return all.at(-1)!;
  };
  const card = async () => (await myHomes(member)).cards[0]!;
  const at = async (token: string) => (await renterLeaseFor(token))!.lease.standing;

  /** Sent, and signed by everyone, with one landlord. */
  async function signed(names = ['Ana Silva'], over: Record<string, string> = {}) {
    const links = await ready(...names);
    expect(await send(typed(over))).toBeNull();
    const { id } = await theLease();
    for (const token of links) await signAsRenter(token, id);
    const declan = await linkIn('l', DECLAN.email0, 'lease_turn');
    await signForHome({ visit: (await landlordVisitFrom(declan))! }, id);
    return { links, id, declan };
  }

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
  });

  it('two renters and two landlords sign, and the keys wait for the money', async () => {
    const [ana, luis] = (await ready('Ana Silva', 'Luís Costa')) as [string, string];
    expect(await card()).toMatchObject({ title: 'Ana and Luís are ready', primary: 'send_lease' });
    expect(await send(typed(NIAMH))).toBeNull();
    const { id, document } = await theLease();
    const words = JSON.stringify(document);
    // The names on their IDs, and both owners with their addresses.
    for (const each of ['Ana Silva', 'Luís Costa', 'Declan Roche', 'Niamh Roche', '4 Sea Road']) {
      expect(words).toContain(each);
    }
    expect(await card()).toMatchObject({ title: 'Out for signing', needsYou: false });
    expect((await card()).signers.map((each) => each.hasSigned)).toEqual([
      false,
      false,
      false,
      false,
    ]);

    // The landlords are asked last, once every renter has signed.
    expect(await sentTo(DECLAN.email0, 'lease_turn')).toEqual([]);
    await signAsRenter(ana, id);
    expect(await at(ana)).toMatchObject({ at: 'signed' });
    expect(await at(luis)).toEqual({ at: 'sign' });
    expect(await sentTo(DECLAN.email0, 'lease_turn')).toEqual([]);
    await signAsRenter(luis, id);
    const declan = await linkIn('l', DECLAN.email0, 'lease_turn');
    const niamh = await linkIn('l', NIAMH.email1, 'lease_turn');
    expect((await landlordLeaseFor(declan))!.lease).toMatchObject({
      isTurn: true,
      signAs: 'Declan Roche',
      renters: ['Ana Silva', 'Luís Costa'],
    });
    await signForHome({ visit: (await landlordVisitFrom(declan))! }, id);
    expect((await theLease()).status).toBe('out');
    // Nothing is asked for, and no account is shown, until everyone has signed.
    expect((await renterLeaseFor(ana))!.payInto).toBeNull();
    await expect(confirmMoney(member, lettingId, id)).rejects.toThrow('Everyone has to sign');
    await signForHome({ visit: (await landlordVisitFrom(niamh))! }, id);

    expect(await at(ana)).toEqual({ at: 'pay' });
    expect((await renterLeaseFor(ana))!.payInto).toMatchObject({
      ok: true,
      iban: expect.any(String),
    });
    const before = await inHome((tx) => tx.select().from(leases));
    await handOverKeys(
      { organisationId: member.organisationId, leaseId: id },
      new Date(Date.now() + 30 * DAY),
    );
    expect((await inHome((tx) => tx.select().from(leases)))[0]!.keysAt).toBe(before[0]!.keysAt);

    await sayPaid(ana, id);
    expect(await at(luis)).toEqual({ at: 'said_paid' });
    expect(await card()).toMatchObject({ needsYou: true, primary: 'money', leaseId: id });
    await confirmMoney(member, lettingId, id);
    expect(await at(ana)).toMatchObject({ at: 'keys', ready: false });
    await handOverKeys({ organisationId: member.organisationId, leaseId: id });
    expect((await theLease()).keysAt).toBeNull();
    await handOverKeys(
      { organisationId: member.organisationId, leaseId: id },
      new Date(Date.now() + 21 * DAY),
    );
    expect((await theLease()).keysAt).not.toBeNull();
    // What they showed to be chosen goes with the keys. The lease stays.
    const kept = await inHome((tx) => tx.select().from(checks));
    expect(kept.filter((each) => each.kind === 'income' && each.resultSealed)).toEqual([]);
  });

  it('can’t be sent before the checks are back, or to nobody', async () => {
    await ready('Ana Silva');
    await inHome((tx) =>
      tx.update(checks).set({ status: 'to_do' }).where(eq(checks.kind, 'income')),
    );
    expect(await leaseStartFor(member, lettingId)).toEqual({ ok: false, why: 'checks' });
    await expect(send(typed())).rejects.toThrow('checks');
    await takeBackOffer(member, lettingId);
    expect(await leaseStartFor(member, lettingId)).toEqual({ ok: false, why: 'not_offered' });
  });

  it('holds the rent to the law, and never above the advert', async () => {
    await ready('Ana Silva');
    const last = { notLet: '', lastRent: euro(rentCents - 20_000), lastSetOn: day(-365) };
    expect(await send(typed(last))).toEqual({
      rent: 'That’s over the most this rent can be.',
    });
    expect(await inHome((tx) => tx.select().from(leases))).toEqual([]);
    expect(await send(typed({ rent: euro(rentCents + 100) }))).toMatchObject({
      rent: 'It can’t be more than the advert said.',
    });
    // The last tenants left by their own choice, so the cap isn't what holds it.
    expect(await send(typed({ ...last, ending: 'left' }))).toBeNull();
    expect(await theLease()).toMatchObject({ lastRentCents: rentCents - 20_000 });
  });

  it('something put right is signed again by everyone, and the old one can’t be', async () => {
    const [ana] = (await ready('Ana Silva')) as [string];
    await send(typed());
    const first = await theLease();
    await signAsRenter(ana, first.id);
    expect(await send(typed({ start: day(25) }))).toBeNull();
    const second = await theLease();
    expect(second.id).not.toBe(first.id);
    expect(await at(ana)).toEqual({ at: 'sign' });
    await expect(signAsRenter(ana, first.id)).rejects.toThrow('changed since');
    expect((await renterLeaseFor(ana))!.lease.terms.startDate).toBe(day(25));
    // The account, the address and the phone number were asked once.
    const start = await leaseStartFor(member, lettingId);
    expect(start).toMatchObject({
      ok: true,
      start: { needsAccount: false, needsPhone: false, owners: [{ address: '4 Sea Road' }] },
    });
  });

  it('the first account tenants pay into is kept only once they’ve confirmed it’s them', async () => {
    await ready('Ana Silva');
    const asked = await sendLease(member, lettingId, typed()).catch((error: unknown) => error);
    expect(asked).toBeInstanceOf(ConfirmationNeeded);
    const kept = () =>
      inHome(async (tx) => {
        const [own] = await tx
          .select({ iban: organisations.paymentIban })
          .from(organisations)
          .where(eq(organisations.id, member.organisationId));
        return own!.iban;
      });
    expect(await kept()).toBeNull();
    expect(await theLease()).toBeUndefined();
    expect(await send(typed())).toBeNull();
    expect(await kept()).not.toBeNull();
    // Once it's there, sending another asks nothing more.
    expect(await sendLease(member, lettingId, typed({ start: day(25) }))).toBeNull();
  });

  it('comes in two parts, and nothing runs out', async () => {
    const { links, id } = await signed();
    await sayPaid(links[0]!, id);
    await moneyNotYet(member, lettingId, id, rentCents);
    expect(await card()).toMatchObject({
      needsYou: false,
      title: expect.stringContaining('Waiting'),
    });
    expect((await renterLeaseFor(links[0]!))!.lease).toMatchObject({ leftCents: rentCents });
    await moneyNotYet(member, lettingId, id, rentCents * 2);
    expect(await at(links[0]!)).toMatchObject({ at: 'keys' });
  });

  it('a booking deposit comes off what’s left to pay', async () => {
    const { links } = await signed(['Ana Silva'], { booking: '500' });
    expect((await renterLeaseFor(links[0]!))!.lease.leftCents).toBe(rentCents * 2 - 50_000);
  });

  it('an account that changes while they’re paying is hidden until they’ve rung', async () => {
    const { links, id } = await signed();
    const [ana] = links as [string];
    await inHome(async (tx) => {
      await tx
        .update(organisations)
        .set({ paymentIban: 'IE64IRCE92050112345678', paymentAccountChangedAt: new Date() });
      await accountChangedIn(tx, member);
    });
    const hidden = (await renterLeaseFor(ana))!.payInto!;
    expect(hidden).toMatchObject({ ok: false });
    expect(JSON.stringify(hidden)).not.toContain('IE64');
    const [told] = await sentTo(emailOf('Ana'), 'account_changed');
    expect(told!.body).not.toMatch(/IE\d\d/);
    await sayRang(ana, id);
    expect((await renterLeaseFor(ana))!.payInto).toMatchObject({ ok: true });
  });

  it('put right after part of it is paid, what’s paid stays paid and they still ring first', async () => {
    const { links, id } = await signed(['Ana Silva']);
    await sayPaid(links[0]!, id);
    await moneyNotYet(member, lettingId, id, rentCents);
    await inHome((tx) =>
      tx
        .update(organisations)
        .set({ paymentIban: 'IE64IRCE92050112345678', paymentAccountChangedAt: new Date() })
        .where(eq(organisations.id, member.organisationId)),
    );
    expect(await send(typed())).toBeNull();
    const again = await theLease();
    expect(again).toMatchObject({ status: 'out', arrivedCents: rentCents });
    await signAsRenter(links[0]!, again.id);
    const declan = await linkIn('l', DECLAN.email0, 'lease_turn');
    await signForHome({ visit: (await landlordVisitFrom(declan))! }, again.id);
    const page = (await renterLeaseFor(links[0]!))!;
    expect(page.lease.leftCents).toBe(rentCents);
    expect(page.payInto).toMatchObject({ ok: false });
    // If it comes to nothing now, what they paid is still there to send back.
    await takeBackOffer(member, lettingId);
    expect(await card()).toMatchObject({ primary: 'sent_back' });
  });

  it('no email ever says where to pay', async () => {
    const { links, id } = await signed(['Ana Silva', 'Luís Costa']);
    await sayPaid(links[0]!, id);
    await confirmMoney(member, lettingId, id);
    const all = await inHome((tx) => tx.select().from(messages));
    expect(all.length).toBeGreaterThan(4);
    for (const each of all) expect(each.body.replace(/\s/g, '')).not.toContain(IBAN);
  });

  it('what falls through after paying goes back in full, as a job on the card', async () => {
    const { links, id } = await signed();
    await sayPaid(links[0]!, id);
    await takeBackOffer(member, lettingId);
    expect((await theLease()).status).toBe('ended');
    expect(await renterLeaseFor(links[0]!)).toBeNull();
    expect(await card()).toMatchObject({ needsYou: true, primary: 'sent_back' });
    await moneyWentBack(member, lettingId);
    expect((await card()).primary).not.toBe('sent_back');
  });

  it('once everyone has signed, nobody steps away by a tap', async () => {
    const { links, id } = await signed(['Ana Silva', 'Luís Costa']);
    await withdraw(links[0]!).catch(() => undefined);
    await withdraw(links[1]!).catch(() => undefined);
    expect(await theLease()).toMatchObject({ id, status: 'signed' });
  });

  it('everyone keeps a copy, and nobody else can open it', async () => {
    const { links, id, declan } = await signed();
    await sealLease({ organisationId: member.organisationId, leaseId: id });
    // Gaff has it now, so the signing service lets go of its own.
    const { providerRef: ref } = await theLease();
    expect((await queuedJobs('close_lease')).map((each) => each.ref)).toContain(ref);
    for (const copy of [
      await leasePaperForRenter(links[0]!, 'signed'),
      await leasePaperForLandlord(declan, 'signed'),
      await paperForTeam(member, lettingId, 'signed'),
    ]) {
      expect(copy).not.toBeNull();
    }
    const other = await createTestMember();
    expect(await paperForTeam(other, lettingId, 'signed').catch(() => null)).toBeNull();
    expect(await leasePaperForRenter('not-a-link', 'signed')).toBeNull();
  });

  it('on paper, the signed copy is added and the rest goes on the same', async () => {
    const [ana] = (await ready('Ana Silva')) as [string];
    await send(typed({ how: 'paper' }));
    expect(await card()).toMatchObject({ needsYou: true, primary: 'add_signed' });
    await expect(signAsRenter(ana, (await theLease()).id)).rejects.toThrow();
    expect(await addSignedCopy(member, lettingId, aPdf())).toBeNull();
    expect(await at(ana)).toEqual({ at: 'pay' });
  });

  it('the agent signs only with the landlord’s own letter', async () => {
    const [ana] = (await ready('Ana Silva')) as [string];
    await send(typed());
    expect(await send(typed({ signs: 'me' }))).toMatchObject({
      signs: expect.any(String),
    });
    const [declan] = await inHome((tx) => tx.select().from(landlords));
    expect(await addAuthority(member, lettingId, declan!.id, aPdf())).toBeNull();
    expect(await send(typed({ signs: 'me' }))).toBeNull();
    const { id } = await theLease();
    await expect(signForHome({ member, lettingId }, id)).rejects.toThrow();
    await signAsRenter(ana, id);
    expect(await card()).toMatchObject({ primary: 'sign_lease' });
    await signForHome({ member, lettingId }, id);
    expect((await theLease()).status).toBe('signed');
  });

  it('an owner signs their own, in their account', async () => {
    member = await createTestMember({ kind: 'private_landlord' });
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
    const [ana] = (await ready('Ana Silva')) as [string];
    await send(typed());
    const { id } = await theLease();
    await signAsRenter(ana, id);
    expect(await card()).toMatchObject({ primary: 'sign_lease' });
    await signForHome({ member, lettingId }, id);
    expect(await at(ana)).toEqual({ at: 'pay' });
  });

  it('reminds only whoever it’s waiting for, twice at most', async () => {
    const [ana] = (await ready('Ana Silva', 'Luís Costa')) as [string];
    await send(typed());
    const { id } = await theLease();
    await signAsRenter(ana, id);
    const of = { organisationId: member.organisationId, leaseId: id };
    await remindLease({ ...of, round: 1 });
    expect(await sentTo(emailOf('Ana'), 'lease_reminder')).toHaveLength(0);
    expect(await sentTo(emailOf('Luís'), 'lease_reminder')).toHaveLength(1);
    await remindLease({ ...of, round: 2 });
    expect(await sentTo(emailOf('Luís'), 'lease_reminder')).toHaveLength(2);
    expect((await queuedJobs('remind_lease')).map((each) => each.round)).not.toContain(3);
  });

  it('the jobs: a notice from the print-outs, the pack, the RTB and the advert', async () => {
    const { links, id } = await signed();
    const jobs = async () => (await card()).jobs.map((each) => each.job);
    expect(await jobs()).toEqual(['notice', 'pack']);
    expect(await addPrintOut(member, lettingId, 'comparables', aPdf())).toBeNull();
    // Nobody rented it for two years: an exemption, which the RTB’s own form has to claim.
    expect((await teamLeaseFor(member, lettingId))!.printOuts).toEqual(['comparables', 'form']);
    expect(await jobs()).toEqual(['notice', 'pack']);
    expect(await addPrintOut(member, lettingId, 'form', aPdf())).toBeNull();
    expect(await jobs()).toEqual(['pack']);
    expect(await savePack(member, lettingId, { contents: '', runs: '' })).toMatchObject({
      contents: expect.any(String),
    });
    await savePack(member, lettingId, { contents: 'A fridge', runs: 'Bins on Tuesday' });
    await expect(jobIsDone(member, lettingId, 'advert')).rejects.toThrow('money is in');
    await sayPaid(links[0]!, id);
    await confirmMoney(member, lettingId, id);
    expect(await jobs()).toEqual(['register', 'advert']);
    await setLastRegistration(member, lettingId, 'RT-1');
    const answers = JSON.stringify(
      await registrationFor(member, lettingId, {
        money: String,
        date: String,
        months: String,
      }),
    );
    expect(answers).toContain('Ana Silva');
    // The RTB asks for it, and Gaff has nowhere to keep one.
    expect(answers).toContain('{"ask":"pps","value":null}');
    await jobIsDone(member, lettingId, 'advert');
    await jobIsDone(member, lettingId, 'register');
    await handOverKeys(
      { organisationId: member.organisationId, leaseId: id },
      new Date(Date.now() + 21 * DAY),
    );
    // Finished with: off the cards, and its lease still a press away.
    expect((await myHomes(member)).cards).toEqual([]);
    expect((await myHomes(member)).hasLet).toBe(true);
    expect(await letHomesFor(member)).toMatchObject([{ lettingId }]);
    expect(await teamLeaseFor(member, lettingId)).not.toBeNull();
    expect((await renterLeaseFor(links[0]!))!.lease).toMatchObject({
      contents: 'A fridge',
      runs: 'Bins on Tuesday',
    });
  });

  it('an agency’s own lease is added by an admin, and taken away again', async () => {
    expect(await addOwnLease(member, aPdf())).toBeNull();
    expect(await ownLeaseFor(member)).not.toBeNull();
    await removeOwnLease(member);
    expect(await ownLeaseFor(member)).toBeNull();
  });

  it('every step is logged, with no name, amount typed or account in it', async () => {
    const { links, id } = await signed();
    await sayPaid(links[0]!, id);
    await confirmMoney(member, lettingId, id);
    const log = await inHome((tx) =>
      tx.select().from(events).where(eq(events.lettingId, lettingId)).orderBy(asc(events.id)),
    );
    const types = log.map((each) => each.type);
    for (const each of ['lease.sent', 'lease.signed']) expect(types).toContain(each);
    expect(JSON.stringify(log.map((each) => each.data))).not.toMatch(/Ana|Declan|IE29|Sea Road/i);
    expect((await queuedJobs('seal_lease')).length).toBeGreaterThan(0);
    expect(await inHome((tx) => tx.select().from(leaseFiles))).toBeDefined();
  });
});
