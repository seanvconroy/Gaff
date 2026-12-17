import { berBandOf, berWords } from '@/domain/lettings/ber';
import styles from './BerBadge.module.css';

/**
 * A home's energy rating as the badge renters know from every Irish advert (section 8, "BER
 * badge"; UX-LS-8, Q89): "BER" on ink, then the rating on its band's own colour, green for A to
 * red for G, pointed like the scale's arrows. The colour never stands alone: the rating is
 * always written on it. `to` makes it a range, for a development's homes: "A2–A3", on the
 * colour of the better one.
 */
export function BerBadge({ rating, to }: { rating: string; to?: string | null }) {
  const band = berBandOf(rating);
  if (!band) return null;
  const range = to && to !== rating && berBandOf(to) ? berWords(to) : null;
  return (
    <span className={styles.badge} data-band={band} data-ber="">
      <span className={styles.label}>BER</span>
      <span className={styles.rating}>
        {berWords(rating)}
        {range ? (
          <>
            <span aria-hidden="true">–</span>
            <span className="visually-hidden"> to </span>
            {range}
          </>
        ) : null}
      </span>
    </span>
  );
}
