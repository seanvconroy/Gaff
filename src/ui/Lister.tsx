import { Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Lister.module.css';

/**
 * Who lets a home (section 8, "Lister"; UX-LS-7, Q87): an agency's logo in a white tile, its
 * name, its licence, and its number to call; a private landlord's first name and what `mark`
 * says of them ("Identity verified"). A person has no picture (rule 3): where there is no logo,
 * there is no tile.
 */
export function Lister({
  name,
  logo,
  line,
  mark,
  call,
}: {
  name: string;
  logo?: { src: string } | null;
  /** One quiet line under the name: "PSRA licence 001239". */
  line?: string | null;
  /** Beside the name: the "Identity verified" pill. */
  mark?: ReactNode;
  /** "Call 01 234 5678", ringing it. */
  call?: { label: string; href: string } | null;
}) {
  return (
    <div className={styles.lister}>
      {logo ? (
        <div className={styles.tile}>
          {/* A lister's own logo, already small where it is kept; the name is beside it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.logo} src={logo.src} alt="" loading="lazy" />
        </div>
      ) : null}
      <div className={styles.words}>
        <p className={styles.nameLine}>
          <span className={styles.name}>{name}</span>
          {mark}
        </p>
        {line ? <p className={styles.line}>{line}</p> : null}
        {call ? (
          <p>
            <a className={styles.call} href={call.href}>
              <Phone size={20} strokeWidth={1.75} aria-hidden="true" />
              {call.label}
            </a>
          </p>
        ) : null}
      </div>
    </div>
  );
}
