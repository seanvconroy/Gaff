import { BadgeCheck, Phone } from 'lucide-react';
import { homePageCopy as copy } from '@/copy/home-page';
import { formatEuro } from '@/lib/format';
import { buttonProps, ButtonLink } from '@/ui/Button';
import s from './private.module.css';

type Price = { rent: number; deposit?: number };

export function Costs({ rent, deposit }: Price) {
  return (
    <div className={s.costs}>
      <p className={s.rent}>
        <strong>{formatEuro(rent)}</strong> a month
      </p>
      {deposit !== undefined && (
        <p className={s.deposit}>{deposit ? formatEuro(deposit) + ' deposit' : 'No deposit'}</p>
      )}
    </div>
  );
}

export function PrivateContact({
  rent,
  deposit,
  ask,
  call,
  name,
  verified,
}: Price & {
  ask: string;
  call: { href: string; label: string } | null;
  name: string;
  verified: boolean;
}) {
  return (
    <aside className={s.card} aria-label={copy.enquire} data-action-bar="">
      <Costs rent={rent} deposit={deposit} />
      <div className={s.buttons}>
        {call && (
          <a {...buttonProps('secondary')} href={call.href} aria-label={call.label}>
            <Phone size={20} aria-hidden="true" />
            <span>{call.label}</span>
          </a>
        )}
        <ButtonLink href={ask} variant="primary">
          {copy.enquire}
        </ButtonLink>
      </div>
      <section className={s.identity} aria-label={copy.letBy}>
        <span className={s.initial} aria-hidden="true">
          {Array.from(name)[0]}
        </span>
        <p className={s.name}>
          <span>{copy.letBy} </span>
          <span>{name}</span>
        </p>
        {verified && (
          <p className={s.verified}>
            <BadgeCheck aria-hidden="true" size={17} />
            {copy.identityVerified}
          </p>
        )}
      </section>
    </aside>
  );
}
