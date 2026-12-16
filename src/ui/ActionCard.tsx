import { Phone } from 'lucide-react';
import Link from 'next/link';
import { buttonProps } from './Button';
import styles from './ActionCard.module.css';

/**
 * The one action on a home's page (section 8, "Action card"; UX-LS-3, Q89): the rent, with the
 * lister's logo at the end of its row as on a home's card; the one primary button, "Enquire";
 * "Call" with the lister's number, where they gave one; and who lets the home, in a quiet line.
 * Two layouts either side of 900px (UX-DS-27): a bar fixed to the foot of a phone's screen
 * (above the tab bar, when there is one), the rent on the left and the buttons on the right,
 * and a card held to the right of the content on a desktop. Nothing else: no line of comfort
 * (Q89 took "Free. You'll hear back either way." out).
 */
export function ActionCard({
  price,
  logo,
  action,
  call,
  by,
  aboveTabBar = false,
  inPlace = false,
  room = true,
}: {
  /** "€1,850 a month", or for a development "From €1,850 a month". */
  price: string;
  /** The lister's logo, named by the lister. Nothing is drawn without one. */
  logo?: { src: string; name: string } | null;
  /** The one primary action: "Enquire". */
  action: { href: string; label: string };
  /**
   * "Call": `label` is what the button says on a desktop, with the number in it ("Call 01 234
   * 5678"); on a phone it is the icon alone, and `label` names it. `href` rings the number.
   * Left out where the lister gave none (UX-LS-3).
   */
  call?: { label: string; href: string } | null;
  /** Who lets the home: "Let by Liffey Quay". It goes to the page's own block about them. */
  by?: { label: string; href: string } | null;
  /** A signed-in visitor has the tab bar at the foot of a phone's screen: sit above it. */
  aboveTabBar?: boolean;
  /** Where it stands in the page at both widths, as on the component page (`/dev/ui`). */
  inPlace?: boolean;
  /**
   * False where the page itself ends clear of the fixed bar, because more of the page comes
   * after the card than the column it is in.
   */
  room?: boolean;
}) {
  return (
    <>
      <aside
        className={`${styles.card} ${aboveTabBar ? styles.aboveTabBar : ''} ${inPlace ? styles.inPlace : ''}`}
        aria-label={action.label}
        data-action-bar=""
      >
        <div className={styles.top}>
          <p className={styles.price}>{price}</p>
          {logo ? (
            // A lister's own logo, already small where it is kept.
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.logo} src={logo.src} alt={logo.name} />
          ) : null}
        </div>
        <div className={styles.buttons}>
          {call ? (
            <a
              href={call.href}
              aria-label={call.label}
              {...buttonProps('secondary')}
              className={`${buttonProps('secondary').className} ${styles.call}`}
            >
              <Phone size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className={styles.callWords}>{call.label}</span>
            </a>
          ) : null}
          <Link
            href={action.href}
            {...buttonProps('primary')}
            className={`${buttonProps('primary').className} ${styles.action}`}
          >
            {action.label}
          </Link>
        </div>
        {by ? (
          <p className={styles.by}>
            <a className={styles.byLink} href={by.href}>
              {by.label}
            </a>
          </p>
        ) : null}
      </aside>
      {/* On a phone the page ends clear of the fixed bar. */}
      {inPlace || !room ? null : <div className={styles.room} aria-hidden="true" />}
    </>
  );
}
