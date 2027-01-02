import { House } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { env } from '@/lib/env';
import { requireMember } from '@/server/auth/member';
import { type HomeCardOnScreen, myHomes, type WhichHome } from '@/server/home-cards/cards';
import { choosingCopy } from '@/copy/choosing';
import { connectCopy } from '@/copy/connect';
import { viewingCardCopy } from '@/copy/set-viewing';
import { type ConnectedInbox, connectionFor } from '@/server/mailboxes/connect';
import { ButtonLink } from '@/ui/Button';
import { DayTimes } from '@/ui/DayTimes';
import { EmptyState } from '@/ui/EmptyState';
import { PickList } from '@/ui/PickList';
import { SubmitButton } from '@/ui/SubmitButton';
import { Pair, TaskCard } from '@/ui/TaskCard';
import { connect } from '../connect/actions';
import { Connect } from '../connect/Connect';
import { answer, everyHome, which as sayWhich, whoCame } from './actions';
import { finishViewings } from './dev-actions';
import { MoreForHome } from './MoreForHome';
import styles from './my-homes.module.css';
import { Preview } from './Preview';
import { Reply } from './Reply';

export const metadata: Metadata = { title: 'Your homes' };

/** A card for each home, showing the one thing that needs someone. What needs them is first. */
export default async function MyHomesPage() {
  const member = await requireMember();
  const [{ cards, which, offerEveryHome, unplaced, addedHomes }, connection] = await Promise.all([
    myHomes(member),
    connectionFor(member),
  ]);
  const closed = connection.inboxes.filter((inbox) => inbox.isClosed);
  const isConnected = connection.inboxes.length > 0 || connection.isForwarding;
  const isEmpty = cards.length === 0 && !which;
  // Nothing here yet, and nothing connected to bring it: that's the one thing to do.
  if (isEmpty && connection.started) redirect('/connect');
  if (isEmpty && !isConnected && unplaced === 0 && addedHomes === 0) return <Connect />;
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
                      hasApplications={card.hasApplications}
                      switchOff={answer.bind(null, card.id)}
                      finish={env().DEV_TOOLS ? finishViewings.bind(null, card.id) : undefined}
                    />
                  ) : undefined
                }
                details={
                  card.days.length > 0 ? (
                    <DayTimes days={card.days} free={viewingCardCopy.free} />
                  ) : undefined
                }
                actions={card.mayAct ? actionsOf(card, card.id === first) : undefined}
              >
                {card.line}
              </TaskCard>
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
        {addedHomes > 0 ? (
          <li>
            <Link className={styles.link} href="/lettings">
              Homes you’ve added to Gaff
            </Link>
          </li>
        ) : null}
      </ul>
    </div>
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
  const viewing = `/my-homes/${card.id}/viewing`;
  const applications = `/my-homes/${card.id}/applications`;
  const switchTo = answer.bind(null, card.id);
  const quiet =
    card.quiet === 'see_checks' ? (
      <ButtonLink href={applications} variant="quiet" fullWidth>
        {choosingCopy.card.checks}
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
      {card.primary && card.primary !== 'switch_on' ? (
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
          <ButtonLink href={`/my-homes/${card.id}`} variant="quiet" fullWidth>
            {card.photo ? 'Edit' : 'Add a photo'}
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
