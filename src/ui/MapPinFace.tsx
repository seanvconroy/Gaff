import { markLabel } from '@/copy/map';
import type { MapMark } from '@/domain/map/layout';
import styles from './SearchMap.module.css';

/**
 * Q70, Q72: what a pin looks like, the same on every map: one white pill. A home's rent; the
 * lowest rent of the homes at one place, with a plus; or how many homes are too close to show
 * apart, which is short, so its pill is round. The home being looked at is ink. It is one element
 * for as long as the pin is in view, so it changes in place and nothing is put over it.
 */
export function MapPinFace({ mark }: { mark: MapMark }) {
  return (
    <span className={styles.pin} data-kind={mark.kind} data-on={mark.on || undefined}>
      {markLabel(mark)}
    </span>
  );
}
