import { pinLabel } from '@/copy/map';
import type { MapMark } from '@/domain/map/layout';
import styles from './SearchMap.module.css';

/**
 * Q70: what a pin looks like, the same on every map. A white pill with the home's rent; where
 * there is no room for the rent it is the same pill, small and without its words, and it opens
 * into the rent when it is pointed at, focused or its home is looked at in the list. It is one
 * element throughout, so it changes smoothly and nothing is put over it or taken away.
 */
export function MapPinFace({ mark }: { mark: MapMark }) {
  return (
    <span
      className={styles.pin}
      data-price={mark.price || undefined}
      data-small={mark.price || mark.on ? undefined : true}
      data-on={mark.on || undefined}
      data-stack={mark.more.length > 0 || undefined}
    >
      <span className={styles.pinLabel}>{pinLabel(mark.group)}</span>
    </span>
  );
}
