import { and, asc, eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, scopeToApplicant, withOrg, withSystem } from '@/db/client';
import {
  applications,
  checkDocuments,
  checks,
  events,
  householdMembers,
  messages,
  organisations,
  renterDocuments,
} from '@/db/schema';
import { withdraw } from '@/server/applying/apply';
import { chooseHousehold, takeBackOffer } from '@/server/applying/offer';
import { emailBounced } from '@/server/answering/undelivered';
import { recordProviderResult, standInCheck } from '@/server/checks/checks';
import { openSharedDocument } from '@/server/documents/letter';
import { sweepDocuments } from '@/server/documents/retention';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import {
  addPaper,
  paperStands,
  papersFor,
  removePaper,
  sendPapers,
  typeInPaper,
} from '@/server/home-checks/papers';
import {
  answerReference,
  cantGiveReference,
  homeReferenceFor,
  referenceOverdue,
} from '@/server/home-checks/referee';
import { remindChecks, sendLinkAgain } from '@/server/home-checks/reminders';
import {
  bothNamesAreMine,
  emailBehind,
  leavePayToOthers,
  nameReferee,
  renterChecksFor,
  showInPerson,
  startScan,
} from '@/server/home-checks/renter';
import { goOnWithoutReference, homeChecksFor, sawId } from '@/server/home-checks/team';
import {
  accountantLetterPdf,
  contractPdf,
  noticeOfAssessmentPdf,
  otherIncomeStatementPdf,
  payslipPdf,
  savingsStatementPdf,
  savedWith,
} from '../fixtures/documents';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, deliverEmail, type Member, queuedJobs, tokenInMessage } from './helpers';

const DAY = 86_400_000;
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const landlordSays = {
  knows: 'yes',
  howLong: '1_to_3',
  paidOnTime: 'always',
  problems: 'none',
  ended: 'they_left',
};

describe('The checks of whoever a home is offered to', () => {
  let member: Member;
  let lettingId: string;
  let applicationId: string;

  const inHome = <T>(read: Parameters<typeof withOrg<T>>[1]) =>
    withOrg(member.organisationId, read);

  /** A household that has applied and been chosen, with a link for each of them. */
  async function offered(...names: string[]): Promise<string[]> {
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
    return Promise.all(names.map((name) => linkOf(name)));
  }
  const emailOf = (name: string) =>
    `${name.split(' ')[0]!.toLowerCase().replace('í', 'i')}@example.ie`;
  const sentTo = (to: string) =>
    inHome((tx) =>
      tx
        .select()
        .from(messages)
        .where(and(eq(messages.toAddress, to), eq(messages.direction, 'outbound')))
        .orderBy(asc(messages.createdAt), asc(messages.sendAt)),
    );
  const linkOf = async (name: string) => {
    const offer = (await sentTo(emailOf(name))).find((each) => each.kind === 'offer');
    return /\/r\/([^\s/?]+)/.exec(offer!.body)![1]!;
  };
  const theirOwn = () =>
    withSystem((tx) =>
      tx.select().from(renterDocuments).where(eq(renterDocuments.applicationId, applicationId)),
    );
  const refereeLink = async (to: string) =>
    /\/reference\/([^\s/?]+)/.exec((await sentTo(to)).at(-1)!.body)![1]!;
  const view = async (token: string) => (await renterChecksFor(token))!;
  const card = async () => (await myHomes(member)).cards[0]!;
  const seen = async () => (await homeChecksFor(member, lettingId))!;
  const checkOf = (kind: 'identity' | 'income' | 'landlord_reference', memberId?: string) =>
    inHome(async (tx) => {
      const [check] = await tx
        .select()
        .from(checks)
        .where(
          and(
            eq(checks.applicationId, applicationId),
            eq(checks.kind, kind),
            memberId ? eq(checks.memberId, memberId) : isNull(checks.memberId),
          ),
        );
      return check!;
    });

  /** "Scan it", and the ID service says this is the name on it. */
  async function scans(token: string, verifiedName: string) {
    const url = await startScan(token);
    const checkId = /checks\/([0-9a-f-]{36})/.exec(url!)![1]!;
    await recordProviderResult(checkId, {
      kind: 'identity',
      result: { verified: true, verifiedName },
    });
  }
  const slips = (name: string, netCents = 341_000) =>
    [75, 45, 15].map((ago) =>
      payslipPdf({ name, date: daysAgo(ago), netCents, frequency: 'Monthly' }),
    );
  async function shows(token: string, way: string, documents: Buffer[]) {
    for (const bytes of documents) expect(await addPaper(token, { way, bytes })).toBeNull();
    expect(await sendPapers(token)).toBe(true);
  }
  async function getsReference(token: string, name: string) {
    const email = `${name.toLowerCase().replaceAll(' ', '.')}@example.com`;
    expect(await nameReferee(token, { is: 'landlord', name, email })).toEqual({});
    expect(await answerReference(await refereeLink(email), landlordSays)).toEqual([]);
  }

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
  });

  it('exist only once the home is offered', async () => {
    const outcome = await deliverEmail(member, daftEnquiryAsSent);
    if (!('applicationId' in outcome)) throw new Error('not placed');
    await setAnswering(member, outcome.lettingId, 'on');
    const token = await tokenInMessage(member, outcome.applicationId, 'first_letter');
    expect(await renterChecksFor(token)).toBeNull();
    expect(await startScan(token)).toBeNull();
    expect(await addPaper(token, { way: 'payslips', bytes: slips('Priya Nair')[0]! })).toBe('link');
    expect(await inHome((tx) => tx.select().from(checks))).toEqual([]);
  });

  it('two people each do their own, and the agent hears when both are ready', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    expect(await view(ana)).toMatchObject({ next: 'identity', others: ['Luís'], isLead: true });
    expect(await view(luis)).toMatchObject({ next: 'identity', others: ['Ana'], isLead: false });
    // A code goes to whoever holds the link, and never to the other.
    expect([await emailBehind(ana), await emailBehind(luis)]).toEqual([
      'ana@example.ie',
      'luis@example.ie',
    ]);
    expect(await card()).toMatchObject({
      title: 'It’s offered to Ana and Luís',
      quiet: 'see_checks',
    });

    await scans(ana, 'ANA MARIA SILVA');
    expect((await view(ana)).next).toBe('pay');
    await shows(ana, 'payslips', slips('Ana Silva'));
    await getsReference(ana, 'Orla Brennan');
    expect(await view(ana)).toMatchObject({
      next: null,
      isAllBack: false,
      waitingOn: [{ name: 'Luís', email: 'luis@example.ie', hasStarted: false }],
    });
    expect((await card()).line).toContain('Waiting for Luís.');

    await scans(luis, 'Luís Costa');
    await shows(luis, 'payslips', slips('Luís Costa', 297_000));
    await getsReference(luis, 'Declan Roche');
    expect((await view(ana)).isAllBack).toBe(true);
    expect(await card()).toMatchObject({
      needsYou: true,
      title: 'Ana and Luís are ready',
      line: 'Every check is back.',
      primary: 'send_lease',
    });
    const { adults, isReady } = await seen();
    expect(isReady).toBe(true);
    expect(adults[0]).toMatchObject({
      name: 'Ana Silva',
      identity: { state: 'done', nameOnId: 'ANA MARIA SILVA', differs: false, seen: 'scan' },
      reference: {
        name: 'Orla Brennan',
        said: { short: 'Always paid on time' },
        doubts: [],
      },
    });
    expect(adults[0]!.pay.papers).toHaveLength(3);
    expect(adults[0]!.pay.papers.every((paper) => paper.opens && !paper.flags.length)).toBe(true);
  });

  it('keeps what one of them adds from the other, and from whoever lets the home', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    const [slip] = slips('Ana Silva');
    await addPaper(ana, { way: 'payslips', bytes: slip! });
    expect((await papersFor(ana))!.papers).toHaveLength(1);
    expect((await papersFor(luis))!.papers).toEqual([]);
    const [member_] = await inHome((tx) => tx.select().from(householdMembers));
    // The database keeps them apart, whatever a query asks for.
    const readAs = (id: string | null) =>
      inHome(async (tx) => {
        if (id) await scopeToApplicant(tx, id);
        return (await tx.select().from(renterDocuments)).length;
      });
    expect(await readAs(null)).toBe(0);
    expect(await readAs(member_!.id)).toBe(0);
    expect(await readAs(applicationId)).toBe(1);
    const paper = (await papersFor(ana))!.papers[0]!;
    await removePaper(luis, paper.id);
    expect((await papersFor(ana))!.papers).toHaveLength(1);
    expect((await seen()).adults[0]!.pay.papers).toEqual([]);
  });

  it.each([
    [
      'a new job',
      'new_job',
      () => [contractPdf({ name: 'Ana Silva', date: today, yearlyCents: 4_800_000 })],
      'contract',
    ],
    [
      'working for themselves',
      'self_employed',
      () => [
        noticeOfAssessmentPdf({
          name: 'Ana Silva',
          taxYear: Number(today.slice(0, 4)) - 1,
          date: daysAgo(40),
          incomeCents: 5_200_000,
        }),
        accountantLetterPdf({
          name: 'Ana Silva',
          date: daysAgo(20),
          taxYear: Number(today.slice(0, 4)) - 1,
          incomeCents: 5_200_000,
        }),
      ],
      'revenue_statement',
    ],
    [
      'a grant and savings',
      'studying',
      () => [savingsStatementPdf({ name: 'Ana Silva', date: daysAgo(9), balanceCents: 1_200_000 })],
      'regular_income',
    ],
  ])('%s gets through', async (_what, way, documents, kind) => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await scans(ana, 'Ana Silva');
    await shows(ana, way, documents());
    await getsReference(ana, 'Orla Brennan');
    const { isReady, adults } = await seen();
    expect(isReady).toBe(true);
    expect(adults[0]!.pay.papers[0]).toMatchObject({ kind, flags: [] });
  });

  it('a pension or HAP gets through as an amount: never the statement, or who pays it', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await scans(ana, 'Ana Silva');
    // Added among payslips by mistake: what it is wins over where it was dropped.
    await shows(ana, 'payslips', [
      otherIncomeStatementPdf({ name: 'Ana Silva', date: daysAgo(9), amountCents: 28_930 }),
    ]);
    const [shared] = (await seen()).adults[0]!.pay.papers;
    expect(shared).toMatchObject({
      kind: 'regular_income',
      opens: false,
      reading: { employer: null, amountCents: 28_930, period: 'weekly' },
    });
    expect(await openSharedDocument(member, lettingId, shared!.id)).toBeNull();
    const [row] = await inHome((tx) => tx.select().from(checkDocuments));
    expect(row).toMatchObject({ storageKey: null, contentType: null });
    // Nothing of the renter's own is left, file or reading.
    expect(await theirOwn()).toEqual([]);
    expect(JSON.stringify(await inHome((tx) => tx.select().from(events)))).not.toContain(
      'other_income',
    );
  });

  it('a statement Gaff can’t read is typed in first, and says so', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await addPaper(ana, {
      way: 'support',
      bytes: payslipPdf({ name: 'Ana Silva', date: today, netCents: 1 }),
    });
    await addPaper(ana, {
      way: 'support',
      bytes: contractPdf({ name: 'x', date: 'x', yearlyCents: 0 }),
    });
    const unread = (await papersFor(ana))!.papers.find((paper) => !paper.reading)!;
    expect(unread.flags).toEqual(['not_read']);
    expect(await typeInPaper(ana, unread.id, { amount: 'lots', period: 'weekly' })).toEqual({
      amount: 'amount',
    });
    expect(await typeInPaper(ana, unread.id, { amount: '289.30', period: 'weekly' })).toEqual({});
    await sendPapers(ana);
    const papers = (await seen()).adults[0]!.pay.papers;
    expect(papers.find((paper) => paper.typedIn)).toMatchObject({
      reading: { amountCents: 28_930, period: 'weekly' },
      flags: [],
    });
  });

  it('asks the renter about a document first, and the agent hears what they said', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    const edited = savedWith(slips('Ana Silva')[2]!, 'Adobe Photoshop 25.0');
    await addPaper(ana, { way: 'payslips', bytes: edited });
    await addPaper(ana, { way: 'payslips', bytes: slips('Helen Doyle')[1]! });
    const [first, second] = (await papersFor(ana))!.papers;
    expect([first!.flags, second!.flags]).toEqual([['edited'], ['name_differs']]);
    await paperStands(ana, second!.id);
    expect((await papersFor(ana))!.papers[1]!.stands).toBe(true);
    await sendPapers(ana);
    const papers = (await seen()).adults[0]!.pay.papers;
    expect(papers.map(({ flags, stands }) => ({ flags, stands }))).toEqual([
      { flags: ['edited'], stands: false },
      { flags: ['name_differs'], stands: true },
    ]);
  });

  it('records each opening of a document', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await shows(ana, 'payslips', slips('Ana Silva'));
    const [paper] = (await seen()).adults[0]!.pay.papers;
    expect((await openSharedDocument(member, lettingId, paper!.id))!.contentType).toBe(
      'application/pdf',
    );
    const opened = (await inHome((tx) => tx.select().from(events))).filter(
      (each) => each.type === 'document.viewed',
    );
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ actorId: member.userId, data: { documentId: paper!.id } });
    const stranger = await createTestMember();
    expect(await openSharedDocument(stranger, lettingId, paper!.id)).toBeNull();
  });

  it('only one of them may be paying, and never nobody', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    expect(await leavePayToOthers(luis)).toBe(true);
    expect((await view(ana)).mayLeavePay).toBe(false);
    expect(await leavePayToOthers(ana)).toBe(false);
    expect((await seen()).adults[1]!.pay).toMatchObject({ state: 'done', leftToOthers: true });
  });

  it('if the one who pays isn’t moving in, it’s asked of the other after all', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    await leavePayToOthers(ana);
    await withdraw(luis);
    expect((await view(ana)).states.pay).toBe('to_do');
  });

  it('an ID can be shown to a person instead, and the record says who saw it', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await showInPerson(ana);
    expect(await view(ana)).toMatchObject({ next: 'pay', states: { identity: 'waiting' } });
    expect(await card()).toMatchObject({
      needsYou: true,
      title: 'Check Ana’s ID',
      primary: 'check_id',
    });
    await sawId(member, lettingId, (await checkOf('identity')).id, 'video');
    expect((await view(ana)).states.identity).toBe('done');
    expect((await seen()).adults[0]!.identity).toMatchObject({ seen: 'video', differs: false });
    const done = (await inHome((tx) => tx.select().from(events))).find(
      (each) => each.type === 'check.completed',
    );
    expect(done).toMatchObject({ actorId: member.userId, data: { seen: 'video' } });
  });

  it('another name on an ID is asked about first', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await scans(ana, 'Ana Pereira');
    expect(await view(ana)).toMatchObject({
      next: 'identity',
      identity: { otherName: 'Ana Pereira', name: 'Ana Silva' },
    });
    // The wrong card: scanned again, until they say both names are theirs.
    await scans(ana, 'Ana Costa');
    expect((await view(ana)).identity.otherName).toBe('Ana Costa');
    await scans(ana, 'Ana Pereira');
    await bothNamesAreMine(ana);
    expect(await startScan(ana)).toBeNull();
    expect((await view(ana)).next).toBe('pay');
    expect((await seen()).adults[0]!.identity).toMatchObject({
      differs: true,
      nameOnId: 'Ana Pereira',
      state: 'done',
    });
    // Payslips in either name are theirs.
    await addPaper(ana, { way: 'payslips', bytes: slips('Ana Silva')[2]! });
    await addPaper(ana, { way: 'payslips', bytes: slips('Ana Pereira')[1]! });
    expect((await papersFor(ana))!.papers.flatMap((paper) => paper.flags)).toEqual([]);
  });

  it('the stand-in shows each adult’s own name', async () => {
    const [, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    const url = await startScan(luis);
    const checkId = /checks\/([0-9a-f-]{36})/.exec(url!)![1]!;
    expect((await standInCheck(checkId))!.name).toBe('Luís Costa');
  });

  describe('a referee', () => {
    it('is never told which home, and can be asked about once', async () => {
      const [ana] = (await offered('Ana Silva')) as [string];
      const own = await nameReferee(ana, { is: 'landlord', name: 'Me', email: 'ANA@example.ie' });
      expect(own.email).toContain('your own email');
      expect(await nameReferee(ana, { is: 'landlord', name: '', email: 'x' })).toMatchObject({
        name: 'Enter their name.',
        email: 'Enter their email address.',
      });
      await nameReferee(ana, { is: 'landlord', name: 'Orla Brennan', email: 'orla@example.com' });
      const asked = await sentTo('orla@example.com');
      expect(asked.map((each) => [each.kind, each.status])).toEqual([
        ['reference_request', expect.stringMatching(/queued|scheduled|sent/)],
        ['reference_reminder', 'scheduled'],
        ['reference_reminder', 'scheduled'],
      ]);
      expect(asked[0]!.body).toContain('gave us your name as their last landlord');
      expect(asked[0]!.body).not.toMatch(/Grove|€/);
      const token = await refereeLink('orla@example.com');
      expect(await homeReferenceFor(token)).toMatchObject({ renter: 'Ana Silva', ended: null });
      expect(await answerReference(token, { knows: 'yes' })).toContain('paidOnTime');
      expect(await answerReference(token, landlordSays)).toEqual([]);
      expect((await homeReferenceFor(token))!.ended).toBe('answered');
      expect((await sentTo('orla@example.com')).slice(1).map((each) => each.status)).toEqual([
        'cancelled',
        'cancelled',
      ]);
    });

    it('who can’t give one, or never answers, leaves it with the renter again', async () => {
      const [ana] = (await offered('Ana Silva')) as [string];
      const ask = (name: string, is = 'landlord') =>
        nameReferee(ana, { is, name, email: `${name.toLowerCase()}@example.com` });
      await ask('Orla');
      const orla = await refereeLink('orla@example.com');
      await cantGiveReference(orla);
      expect(await view(ana)).toMatchObject({
        states: { reference: 'to_do' },
        reference: { name: 'Orla', missed: 'cant_give' },
      });
      await ask('Brian', 'employer');
      // Orla's link opens nothing now that Brian has been asked.
      expect(await homeReferenceFor(orla)).toBeNull();
      const { id } = await checkOf('landlord_reference');
      await referenceOverdue({ organisationId: member.organisationId, checkId: id });
      expect((await view(ana)).reference.missed).toBe('no_answer');
      const told = (await sentTo('ana@example.ie')).filter(
        (each) => each.kind === 'reference_missing',
      );
      expect(
        told.map((each) => each.body.split('\n').find((line) => /Orla|Brian/.test(line))),
      ).toEqual([
        expect.stringContaining('Orla can’t give you a reference'),
        expect.stringContaining('Brian hasn’t answered'),
      ]);
      // A late answer is still welcome.
      const brian = await refereeLink('brian@example.com');
      await answerReference(brian, { knows: 'yes', howLong: 'over_3', job: 'permanent' });
      expect((await view(ana)).states.reference).toBe('done');
    });

    it('whose address turns the email away is the renter’s to put right, once', async () => {
      const [ana] = (await offered('Ana Silva')) as [string];
      const ask = (email: string) => nameReferee(ana, { is: 'landlord', name: 'Orla', email });
      await ask('orla@exmaple.com');
      const [first] = await sentTo('orla@exmaple.com');
      const bounce = async () => {
        await inHome((tx) =>
          tx
            .update(messages)
            .set({ status: 'sent', providerMessageId: 'bounce-1' })
            .where(eq(messages.id, first!.id)),
        );
        await emailBounced('bounce-1');
      };
      await bounce();
      expect((await view(ana)).reference.missed).toBe('undelivered');
      await ask('orla@example.com');
      await bounce();
      expect((await view(ana)).states.reference).toBe('waiting');
    });

    it('who looks like somebody moving in is for a person to weigh up', async () => {
      const [ana] = (await offered('Ana Silva')) as [string];
      const email = 'ana.silva91@gmail.com';
      await nameReferee(ana, { is: 'landlord', name: 'Peter Lane', email });
      await answerReference(await refereeLink(email), landlordSays);
      expect((await seen()).adults[0]!.reference.doubts).toEqual(['like_theirs']);
      expect((await card()).needsYou).toBe(false);
    });

    it('can be gone on without, by a person', async () => {
      const [ana] = (await offered('Ana Silva')) as [string];
      await nameReferee(ana, { is: 'landlord', name: 'Orla', email: 'orla@example.com' });
      const token = await refereeLink('orla@example.com');
      await goOnWithoutReference(member, lettingId, (await checkOf('landlord_reference')).id);
      expect((await view(ana)).states.reference).toBe('done');
      expect(await answerReference(token, landlordSays)).toBeNull();
      expect((await seen()).adults[0]!.reference.goneWithout).toBe(true);
    });
  });

  it('reminds only whoever has something to do, twice', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    expect(await queuedJobs('remind_checks')).toContainEqual({
      organisationId: member.organisationId,
      applicationId,
      round: 1,
    });
    await scans(ana, 'Ana Silva');
    await shows(ana, 'payslips', slips('Ana Silva'));
    await nameReferee(ana, { is: 'landlord', name: 'Orla', email: 'orla@example.com' });
    await remindChecks({ organisationId: member.organisationId, applicationId, round: 1 });
    const reminders = async (name: string) =>
      (await sentTo(emailOf(name))).filter((each) => each.kind === 'checks_reminder');
    expect(await reminders('Ana Silva')).toEqual([]);
    const [toLuis] = await reminders('Luís Costa');
    expect(toLuis!.body).toContain('show who you are, show you can pay the rent');
    // The link in it is his own.
    const again = /\/r\/([^\s/?]+)/.exec(toLuis!.body)![1]!;
    expect((await view(again)).isLead).toBe(false);
    const mine = (await queuedJobs('remind_checks')).filter(
      (each) => each.applicationId === applicationId,
    );
    expect(mine.at(-1)).toMatchObject({ round: 2 });
    await takeBackOffer(member, lettingId);
    await remindChecks({ organisationId: member.organisationId, applicationId, round: 2 });
    expect(await reminders('Luís Costa')).toHaveLength(1);
    expect(await renterChecksFor(luis)).toBeNull();
  });

  it('a partner’s email can be put right until they’ve started', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    const memberId = (await view(ana)).waitingOn[0]!.memberId!;
    expect(await sendLinkAgain(ana, memberId, 'ana@example.ie')).toContain('an email of their own');
    // Only whoever asked about the home can.
    await sendLinkAgain(luis, memberId, 'other@example.ie');
    expect(await sentTo('other@example.ie')).toEqual([]);
    expect(await sendLinkAgain(ana, memberId, 'luis.costa@example.ie')).toBeNull();
    const [sent] = await sentTo('luis.costa@example.ie');
    const fresh = /\/r\/([^\s/?]+)/.exec(sent!.body)![1]!;
    expect(await emailBehind(fresh)).toBe('luis.costa@example.ie');
    // Whoever has the old address has a page no longer.
    expect(await renterChecksFor(luis)).toBeNull();
    await scans(fresh, 'Luís Costa');
    await sendLinkAgain(ana, memberId, 'third@example.ie');
    expect(await emailBehind(fresh)).toBe('luis.costa@example.ie');
  });

  it('a partner’s email put right takes nothing they had added with it', async () => {
    const [ana, luis] = (await offered('Ana Silva', 'Luís Costa')) as [string, string];
    const memberId = (await view(ana)).waitingOn[0]!.memberId!;
    await addPaper(luis, { way: 'payslips', bytes: slips('Luís Costa')[0]! });
    // As when an offer ends and is made again the same day: nothing started, a paper left over.
    await inHome((tx) => tx.update(checks).set({ status: 'to_do' }));
    expect(await sendLinkAgain(ana, memberId, 'luis.costa@example.ie')).toBeNull();
    const left = await withSystem((tx) =>
      tx.select().from(renterDocuments).where(eq(renterDocuments.memberId, memberId)),
    );
    expect(left).toEqual([]);
  });

  it('end with the offer: documents go, referees are left alone, and a passed ID stays', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await scans(ana, 'Ana Silva');
    await shows(ana, 'payslips', slips('Ana Silva'));
    const [paper] = (await seen()).adults[0]!.pay.papers;
    await nameReferee(ana, { is: 'landlord', name: 'Orla', email: 'orla@example.com' });
    const orla = await refereeLink('orla@example.com');
    await takeBackOffer(member, lettingId);
    expect(await openSharedDocument(member, lettingId, paper!.id)).toBeNull();
    expect(await homeReferenceFor(orla)).toBeNull();
    expect(await checkOf('income')).toMatchObject({ status: 'to_do', resultSealed: null });
    expect(await checkOf('landlord_reference')).toMatchObject({
      status: 'to_do',
      refereeName: null,
      refereeEmail: null,
    });
    expect((await checkOf('identity')).status).toBe('passed');
    const kept = () => inHome((tx) => tx.select().from(checkDocuments));
    expect((await kept()).every((row) => row.readingSealed === null)).toBe(true);
    await sweepDocuments(new Date(Date.now() + 1000), {
      onlyOrganisationId: member.organisationId,
    });
    expect((await kept()).every((row) => row.storageKey === null && row.deletedAt)).toBe(true);
  });

  it('anything added and never sent goes that night too', async () => {
    const [ana] = (await offered('Ana Silva')) as [string];
    await addPaper(ana, { way: 'payslips', bytes: slips('Ana Silva')[0]! });
    await sweepDocuments();
    expect(await theirOwn()).toHaveLength(1);
    await withdraw(ana);
    await sweepDocuments();
    expect((await theirOwn()).filter((row) => row.deletedAt === null)).toEqual([]);
  });

  it('a landlord letting their own home shows who they are too', async () => {
    member = await createTestMember({ kind: 'private_landlord', confirmed: false });
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
    await offered('Ana Silva');
    expect(await seen()).toMatchObject({ needsOwnId: true, hasLandlord: false, isReady: false });
    expect(await card()).toMatchObject({ title: 'Show who you are', primary: 'own_id' });
  });
});
