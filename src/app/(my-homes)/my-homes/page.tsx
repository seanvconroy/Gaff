import { House } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireMember } from '@/server/auth/member';
import { myHomes } from '@/server/home-cards/cards';
import { EmptyState } from '@/ui/EmptyState';
import { SubmitButton } from '@/ui/SubmitButton';
import { TaskCard } from '@/ui/TaskCard';
import { answer } from './actions';
import styles from './my-homes.module.css';

export const metadata: Metadata = { title: 'Your homes' };

const buttons = {
  switch_on: { words: 'Switch on', to: 'on' },
  switch_off: { words: 'Switch off', to: 'off' },
  not_now: { words: 'Not now', to: 'off' },
} as const;

/** A card for each home, showing the one thing that needs someone. What needs them is first. */
export default async function MyHomesPage() {
  const { cards, unplaced, addedHomes } = await myHomes(await requireMember());
  // One primary button on the screen: the first card's that needs someone.
  const first = cards.find((card) => card.needsYou && card.mayAct)?.id;
  return (
    <div className={styles.column}>
      <h1 className={cards.length > 0 ? styles.hidden : 'type-display-mobile'}>Your homes</h1>
      {cards.length === 0 ? (
        <EmptyState icon={House} title="No homes yet">
          <p>A home appears here by itself when the first enquiry about it arrives.</p>
        </EmptyState>
      ) : (
        <ul className={styles.cards}>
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
                actions={
                  card.mayAct ? (
                    <form action={answer.bind(null, card.id)} className={styles.buttons}>
                      {card.primary ? (
                        <SubmitButton
                          variant={card.id === first ? 'primary' : 'secondary'}
                          fullWidth
                          name="answering"
                          value={buttons[card.primary].to}
                        >
                          {buttons[card.primary].words}
                        </SubmitButton>
                      ) : null}
                      {card.quiet ? (
                        <SubmitButton
                          variant="quiet"
                          fullWidth
                          name="answering"
                          value={buttons[card.quiet].to}
                        >
                          {buttons[card.quiet].words}
                        </SubmitButton>
                      ) : null}
                    </form>
                  ) : undefined
                }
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
