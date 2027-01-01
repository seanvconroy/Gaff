import { House } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireMember } from '@/server/auth/member';
import { type HomeCardOnScreen, myHomes, type WhichHome } from '@/server/home-cards/cards';
import { ButtonLink } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { SubmitButton } from '@/ui/SubmitButton';
import { Pair, TaskCard } from '@/ui/TaskCard';
import { answer, everyHome, which as sayWhich } from './actions';
import styles from './my-homes.module.css';
import { Preview } from './Preview';
import { Reply } from './Reply';

export const metadata: Metadata = { title: 'Your homes' };

/** A card for each home, showing the one thing that needs someone. What needs them is first. */
export default async function MyHomesPage() {
  const { cards, which, offerEveryHome, unplaced, addedHomes } = await myHomes(
    await requireMember(),
  );
  // One primary button on the screen: the first card's that needs someone.
  const first = which ? null : cards.find((card) => card.needsYou && card.mayAct)?.id;
  return (
    <div className={styles.column}>
      <h1 className={cards.length > 0 ? styles.hidden : 'type-display-mobile'}>Your homes</h1>
      {cards.length === 0 && !which ? (
        <EmptyState icon={House} title="No homes yet">
          <p>A home appears here by itself when the first enquiry about it arrives.</p>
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
                tone={
                  card.needsYou ? 'accent' : card.quiet === 'switch_off' ? 'success' : 'neutral'
                }
                address={card.address}
                title={card.title}
                photo={card.photo}
                actions={card.mayAct ? actionsOf(card, card.id === first) : undefined}
              >
                {card.line}
              </TaskCard>
            </li>
          ))}
        </ul>
      )}
      {unplaced > 0 || addedHomes > 0 ? (
        <ul className={styles.links}>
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
      ) : null}
    </div>
  );
}

/** A card's one button, and the quiet ones under it. */
function actionsOf(card: HomeCardOnScreen, first: boolean): ReactNode {
  if (card.reply) return <Reply reply={card.reply} first={first} key={card.reply.questionId} />;
  const switchTo = answer.bind(null, card.id);
  const quiet = card.quiet ? (
    <form action={switchTo}>
      <SubmitButton variant="quiet" fullWidth name="answering" value="off">
        {card.quiet === 'not_now' ? 'Not now' : 'Switch off'}
      </SubmitButton>
    </form>
  ) : null;
  return (
    <>
      {card.primary ? (
        <form action={switchTo}>
          <SubmitButton
            variant={first ? 'primary' : 'secondary'}
            fullWidth
            name="answering"
            value="on"
          >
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
