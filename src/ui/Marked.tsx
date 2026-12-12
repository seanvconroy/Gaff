import type { ReactNode } from 'react';
import styles from './Marked.module.css';

/**
 * A control with a word or two on it that sets it apart from the ones beside it: "Last used",
 * on the way a person signed in last time (UX-SI-6). The mark is the brand's tint with the
 * brand's words, and is the screen's one brand emphasis, so a screen marks one control at most.
 *
 * - `on="edge"`: for a button. The mark sits on the button's top edge, at its right, and the
 *   button takes the brand's edge.
 * - `on="label"`: for a field. The mark sits at the right of the field's label.
 *
 * The mark is read with the control when the control names it: pass the same `id` as the
 * control's `aria-describedby`. With no `mark`, the control is drawn as it always is.
 */
export function Marked({
  mark,
  id,
  on,
  children,
}: {
  mark?: ReactNode;
  id: string;
  on: 'edge' | 'label';
  children: ReactNode;
}) {
  return (
    <div className={`${styles.marked} ${mark && on === 'edge' ? styles.edged : ''}`}>
      {children}
      {mark ? (
        <span id={id} className={`${styles.mark} ${styles[on]}`} data-mark>
          {mark}
        </span>
      ) : null}
    </div>
  );
}
