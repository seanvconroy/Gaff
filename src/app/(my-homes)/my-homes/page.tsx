import { House } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { formatDayAndMonth } from '@/lib/format';
import { env } from '@/lib/env';
import { type Member, requireMember } from '@/server/auth/member';
import { type HomeCardOnScreen, myHomes, type WhichHome } from '@/server/home-cards/cards';
import { homeCardsCopy } from '@/copy/home-cards';
import { choosingCopy } from '@/copy/choosing';
import { leaseCopy } from '@/copy/lease';
import { connectCopy } from '@/copy/connect';
import { viewingCardCopy } from '@/copy/set-viewing';
import { type ConnectedInbox, connectionFor } from '@/server/mailboxes/connect';
import { ButtonLink, buttonProps } from '@/ui/Button';
import { DayTimes } from '@/ui/DayTimes';
import { EmptyState } from '@/ui/EmptyState';
import { LinkRows, TickRows } from '@/ui/Rows';
import { BackLink } from '@/ui/Layout';
import { PickList } from '@/ui/PickList';
import { SubmitButton } from '@/ui/SubmitButton';
import { Pair, TaskCard } from '@/ui/TaskCard';
import { connect } from '../connect/actions';
import { Connect } from '../connect/Connect';
import {
  answer,
  everyHome,
  money,
  sentBack,
  stillAvailable,
  which as sayWhich,
  whoCame,
} from './actions';
import { finishViewings } from './dev-actions';
import { MoreForHome } from './MoreForHome';
import styles from './my-homes.module.css';
import { Preview } from './Preview';
import { Reply } from './Reply';

export const metadata: Metadata = { title: 'Your homes' };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A card for each home, showing the one thing that needs someone. What needs them is first. */
export default async function MyHomesPage({
  searchParams,
}: {
  searchParams: Promise<{ development?: string }>;
}) {
  const member = await requireMember();
  const { development } = await searchParams;
  if (development !== undefined) return <DevelopmentHomes member={member} id={development} />;
  const [{ cards, which, offerEveryHome, unplaced, addedHomes, hasLet }, connection] =
    await Promise.all([myHomes(member), connectionFor(member)]);
  const closed = connection.inboxes.filter((inbox) => inbox.isClosed);
  const isConnected = connection.inboxes.length > 0 || connection.isForwarding;
  const isEmpty = cards.length === 0 && !which;
  // Nothing here yet, and nothing connected to bring it: that's the one thing to do.
  if (isEmpty && connection.started) redirect('/connect');
  if (isEmpty && !isConnected && unplaced === 0 && addedHomes === 0 && !hasLet) return <Connect />;
  // One primary button on the screen: the first card's that needs someone.
  const first =
    which || closed.length > 0 ? null : cards.find((card) => card.needsYou && card.mayAct)?.id;
  return (
    <div className={styles.column}>
      <h1 className={isEmpty ? 'type-display-mobile' : styles.hidden}>Your homes</h1>
      {closed.map((inbox, i) => (
        <ClosedCard key={inbox.id} inbox={inbox} first={i === 0} />
      ))}
      {isEmpty ? (
        <EmptyState icon={House} title={isConnected ? 'You’re connected' : 'No homes yet'}>
          <p>A home appears here by itself when the next enquiry about it arrives.</p>
        </EmptyState>
      ) : (
        <ul className={styles.cards}>
          {which ? (
            <li>
              <WhichHomeCard which={which} />
            </li>
          ) : null}
          {offerEveryHome ? (
            <li>
              <EveryHomeCard />
            </li>
          ) : null}
          {cards.map((card) => (
            <li key={card.id}>
              <Card card={card} first={card.id === first} />
            </li>
          ))}
        </ul>
      )}
      <ul className={styles.links}>
        <li>
          <Link className={styles.link} href="/connect">
            {isConnected ? 'Your inbox' : 'Connect your inbox'}
          </Link>
        </li>
        {unplaced > 0 ? (
          <li>
            <Link className={styles.link} href="/inbox">
              {unplaced === 1
                ? '1 email we couldn’t place'
                : `${unplaced} emails we couldn’t place`}
            </Link>
          </li>
        ) : null}
        {hasLet ? (
          <li>
            <Link className={styles.link} href="/my-homes/let">
              {leaseCopy.let.link}
            </Link>
          </li>
        ) : null}
        {addedHomes > 0 ? (
          <li>
            <Link className={styles.link} href="/lettings">
              Homes you’ve added to Gaff
            </Link>
          </li>
        ) : null}
        <li>
          <Link className={styles.link} href="/lettings/new">
            {homeCardsCopy.list}
          </Link>
        </li>
      </ul>
    </div>
  );
}

function Card({ card, first }: { card: HomeCardOnScreen; first: boolean }) {
  const actions = card.mayAct ? actionsOf(card, first) : null;
  return (
    <TaskCard
      id={`home-${card.id}`}
      pill={card.pill}
      tone={card.needsYou ? 'accent' : card.pill === 'Answering' ? 'success' : 'neutral'}
      address={card.address}
      title={card.title}
      photo={card.photo}
      more={
        card.mayAct && card.quiet === 'more' ? (
          <MoreForHome
            id={card.id}
            address={card.address}
            details={changeAt(card)}
            hasApplications={card.hasApplications}
            switchOff={answer.bind(null, card.id)}
            finish={env().DEV_TOOLS ? finishViewings.bind(null, card.id) : undefined}
          />
        ) : undefined
      }
      details={detailsOf(card)}
      actions={
        card.development ? (
          <>
            {actions}
            <ButtonLink
              href={`/my-homes?development=${card.development.id}`}
              variant="quiet"
              fullWidth
            >
              {homeCardsCopy.development(card.development)}
            </ButtonLink>
          </>
        ) : (
          actions
        )
      }
    >
      {card.line}
    </TaskCard>
  );
}

/** Every home in one development, each with its own card. */
async function DevelopmentHomes({ member, id }: { member: Member; id: string }) {
  const { development, cards } = UUID.test(id)
    ? await myHomes(member, new Date(), id)
    : { development: null, cards: [] };
  if (!development) redirect('/my-homes');
  const first = cards.find((card) => card.needsYou && card.mayAct)?.id;
  return (
    <div className={styles.column}>
      <BackLink href="/my-homes">{homeCardsCopy.back}</BackLink>
      <h1 className="type-display-mobile">{development}</h1>
      <ul className={styles.cards}>
        {cards.map((card) => (
          <li key={card.id}>
            <Card card={card} first={card.id === first} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Where the home itself is changed: its listing, if it's on Gaff. */
const changeAt = (card: HomeCardOnScreen) =>
  card.isListed ? `/lettings/${card.id}` : `/my-homes/${card.id}`;

/** What a card holds under its words: a day's times, who has signed, or what's left to do. */
function detailsOf(card: HomeCardOnScreen): ReactNode {
  if (card.days.length > 0) return <DayTimes days={card.days} free={viewingCardCopy.free} />;
  const { card: copy, jobs } = leaseCopy;
  if (card.signers.length === 0 && card.jobs.length === 0) return undefined;
  return (
    <>
      {card.signers.length > 0 ? (
        <TickRows
          label={copy.signers}
          done={copy.hasSigned}
          notYet={copy.notSigned}
          rows={card.signers.map(({ name, hasSigned }) => ({ name, isDone: hasSigned }))}
        />
      ) : null}
      {card.jobs.length > 0 && card.mayAct ? (
        <LinkRows
          label={copy.jobs}
          rows={card.jobs.map(({ job, due }) => ({
            href: `/my-homes/${card.id}/lease/${job}`,
            title: jobs[job].title,
            line: jobs[job].line(formatDayAndMonth(due)),
          }))}
        />
      ) : null}
    </>
  );
}

/** A card's one button, and the quiet ones under it. */
function actionsOf(card: HomeCardOnScreen, first: boolean): ReactNode {
  if (card.reply) return <Reply reply={card.reply} first={first} key={card.reply.questionId} />;
  const variant = first ? 'primary' : 'secondary';
  if (card.whoCame) {
    const { sessionId, people } = card.whoCame;
    return (
      <form action={whoCame.bind(null, card.id, sessionId)} className={styles.buttons}>
        <PickList
          name="came"
          legend={viewingCardCopy.came}
          hideLegend
          groups={[
            {
              items: people.map(({ id, who }) => ({ value: id, label: who, defaultChecked: true })),
            },
          ]}
        />
        <SubmitButton variant={variant} fullWidth>
          {viewingCardCopy.done}
        </SubmitButton>
      </form>
    );
  }
  const lease = `/my-homes/${card.id}/lease`;
  if (card.primary === 'money' && card.leaseId) {
    return (
      <>
        <form action={money.bind(null, card.id, card.leaseId)} className={styles.buttons}>
          <SubmitButton variant={variant} fullWidth name="money" value="in">
            {leaseCopy.card.yes}
          </SubmitButton>
          <SubmitButton variant="quiet" fullWidth name="money" value="not_yet">
            {leaseCopy.card.notYet}
          </SubmitButton>
        </form>
        <ButtonLink href={`${lease}?part=1`} variant="quiet" fullWidth>
          {leaseCopy.team.partLink}
        </ButtonLink>
      </>
    );
  }
  if (card.primary === 'still_available') {
    return (
      <Pair>
        <form action={stillAvailable.bind(null, card.id)}>
          <SubmitButton variant={variant} fullWidth>
            {homeCardsCopy.stillAvailable}
          </SubmitButton>
        </form>
        <ButtonLink href={`/lettings/${card.id}/close`} variant="quiet" fullWidth>
          {homeCardsCopy.itsLet}
        </ButtonLink>
      </Pair>
    );
  }
  if (card.primary === 'see_why') {
    return (
      <ButtonLink href={`/lettings/${card.id}/hidden`} variant={variant} fullWidth>
        {homeCardsCopy.seeWhy}
      </ButtonLink>
    );
  }
  if (card.primary === 'sent_back') {
    return (
      <form action={sentBack.bind(null, card.id)}>
        <SubmitButton variant={variant} fullWidth>
          {leaseCopy.card.sentBack}
        </SubmitButton>
      </form>
    );
  }
  if (card.primary === 'sign_lease') {
    return (
      // A plain link: the signing page's own policy comes with its document.
      <a href={`${lease}/sign`} {...buttonProps(variant, true)}>
        {leaseCopy.card.sign}
      </a>
    );
  }
  if (card.quiet === 'money_in' && card.leaseId) {
    return (
      <Pair>
        <form action={money.bind(null, card.id, card.leaseId)}>
          <SubmitButton variant="secondary" fullWidth name="money" value="in">
            {leaseCopy.card.moneyIn}
          </SubmitButton>
        </form>
        <ButtonLink href={lease} variant="quiet" fullWidth>
          {leaseCopy.card.see}
        </ButtonLink>
      </Pair>
    );
  }
  const viewing = `/my-homes/${card.id}/viewing`;
  const applications = `/my-homes/${card.id}/applications`;
  const switchTo = answer.bind(null, card.id);
  const quiet =
    card.quiet === 'see_checks' ? (
      <ButtonLink href={applications} variant="quiet" fullWidth>
        {choosingCopy.card.checks}
      </ButtonLink>
    ) : card.quiet === 'see_lease' ? (
      <ButtonLink href={lease} variant="quiet" fullWidth>
        {leaseCopy.card.see}
      </ButtonLink>
    ) : card.quiet === 'edit' ? (
      <ButtonLink href={changeAt(card)} variant="quiet" fullWidth>
        {homeCardsCopy.edit}
      </ButtonLink>
    ) : card.quiet && card.quiet !== 'more' ? (
      <form action={switchTo}>
        <SubmitButton variant="quiet" fullWidth name="answering" value="off">
          {card.quiet === 'not_now' ? 'Not now' : 'Switch off'}
        </SubmitButton>
      </form>
    ) : null;
  return (
    <>
      {card.primary && card.primary !== 'switch_on' && card.primary !== 'money' ? (
        <ButtonLink
          href={
            {
              set_viewing: viewing,
              see_who: `${viewing}?more=1`,
              add_time: viewing,
              choose: applications,
              see_applications: applications,
              check_landlord: applications,
              own_id: applications,
              check_id: applications,
              see_checks: applications,
              send_lease: lease,
              add_signed: lease,
            }[card.primary]
          }
          variant={card.primary === 'add_time' ? 'secondary' : variant}
          fullWidth
        >
          {
            {
              set_viewing: viewingCardCopy.set,
              see_who: viewingCardCopy.seeWho,
              add_time: viewingCardCopy.addTime,
              choose: choosingCopy.card.choose,
              see_applications: choosingCopy.card.see,
              check_landlord: choosingCopy.card.checkEmail,
              own_id: choosingCopy.card.ownId,
              check_id: choosingCopy.card.checkId,
              see_checks: choosingCopy.card.checks,
              send_lease: leaseCopy.card.send,
              add_signed: leaseCopy.card.addSigned,
            }[card.primary]
          }
        </ButtonLink>
      ) : null}
      {card.primary === 'switch_on' ? (
        <form action={switchTo}>
          <SubmitButton variant={variant} fullWidth name="answering" value="on">
            Switch on
          </SubmitButton>
        </form>
      ) : null}
      {card.preview ? (
        <Pair>
          <Preview {...card.preview} />
          {quiet}
        </Pair>
      ) : card.quiet === 'switch_off' ? (
        <Pair>
          <ButtonLink href={changeAt(card)} variant="quiet" fullWidth>
            {card.photo ? homeCardsCopy.edit : 'Add a photo'}
          </ButtonLink>
          {quiet}
        </Pair>
      ) : (
        quiet
      )}
    </>
  );
}

/** It might be a home they have already: asked once, and nothing is sent until they say. */
function WhichHomeCard({ which }: { which: WhichHome }) {
  return (
    <TaskCard
      id="which-home"
      pill="New enquiry"
      tone="accent"
      address={which.address}
      title={`Which home is ${which.who} asking about?`}
      actions={
        <form action={sayWhich.bind(null, which.inboundEmailId)} className={styles.buttons}>
          {which.homes.map((home) => (
            <SubmitButton key={home.id} variant="secondary" fullWidth name="home" value={home.id}>
              {home.address}
            </SubmitButton>
          ))}
          <SubmitButton variant="quiet" fullWidth name="home" value="another">
            Another home
          </SubmitButton>
        </form>
      }
    />
  );
}

/** An inbox that stopped letting Gaff in. Before anything else: enquiries are going unanswered. */
function ClosedCard({ inbox, first }: { inbox: ConnectedInbox; first: boolean }) {
  return (
    <TaskCard
      id={`inbox-${inbox.id}`}
      pill={connectCopy.closed.pill}
      tone="accent"
      address={inbox.address}
      title={connectCopy.closed.title(inbox.provider)}
      actions={
        <form action={connect.bind(null, inbox.isShared ? inbox.address : null)}>
          <SubmitButton
            fullWidth
            variant={first ? 'primary' : 'secondary'}
            name="provider"
            value={inbox.provider}
          >
            {connectCopy.closed.button}
          </SubmitButton>
        </form>
      }
    >
      {connectCopy.closed.line}
    </TaskCard>
  );
}

function EveryHomeCard() {
  return (
    <TaskCard
      id="every-home"
      pill="Answering"
      tone="success"
      address="Your next home"
      title="Answer for every new home?"
      actions={
        <form action={everyHome} className={styles.buttons}>
          <SubmitButton fullWidth name="every" value="yes">
            Yes, every new home
          </SubmitButton>
          <SubmitButton variant="quiet" fullWidth name="every" value="no">
            No, ask me each time
          </SubmitButton>
        </form>
      }
    >
      Gaff answers from the first enquiry. Switch off any home when you like.
    </TaskCard>
  );
}
