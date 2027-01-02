'use client';

import { type FormEvent, useMemo, useRef, useState } from 'react';
import { leaseCopy } from '@/copy/lease';
import { leaseDocument, monthsSaid } from '@/copy/templates/lease';
import { amountTyped, isDate } from '@/domain/leases/form';
import { leaseLengths, type LeaseTerms } from '@/domain/leases/lease';
import { type LastEnding, lastEndings, priceIndex, rentAsked } from '@/domain/leases/rent';
import { MOST_BYTES } from '@/domain/home-papers/papers';
import { formatDate, formatEuro } from '@/lib/format';
import type { FormState } from '@/lib/forms';
import type { LeaseStart } from '@/server/leases/send';
import { ConfirmItsYou } from '@/app/(auth)/confirm/ConfirmItsYou';
import { ReadLease } from '@/app/_lease/ReadLease';
import { Button } from '@/ui/Button';
import { Disclosure } from '@/ui/Disclosure';
import { ChoiceGroup, FieldError, SelectField, TextField } from '@/ui/Field';
import { FileSlot } from '@/ui/FileSlot';
import { formClass } from '@/ui/Form';
import { Notice } from '@/ui/Notice';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { addAuthorityAction, removeAuthorityAction, sendLeaseAction } from './actions';
import styles from './send.module.css';

const copy = leaseCopy.send;
const TERMS = ['rent', 'deposit', 'start', 'months', 'booking'] as const;
const plain = (cents: number) => formatEuro(cents).replace('€', '');

/** Everything filled in that Gaff knows, and the one or two things it doesn't. */
export function SendLease({
  lettingId,
  start,
  today,
  email,
  hasPasskey,
}: {
  lettingId: string;
  start: LeaseStart;
  today: string;
  /** Whoever is sending it: where a code goes, the once the account to pay into is added. */
  email: string;
  hasPasskey: boolean;
}) {
  const { home, terms, last, owners } = start;
  const [typed, setTyped] = useState<Record<string, string>>({
    rent: plain(terms.rentCents),
    deposit: plain(terms.depositCents),
    booking: terms.bookingCents > 0 ? plain(terms.bookingCents) : '',
    start: terms.startDate,
    months: String(terms.months),
    lastRent: last ? plain(last.rentCents) : '',
    lastSetOn: last?.setOn ?? '',
    notLet: start.notLet ? 'yes' : '',
    how: 'online',
    signs: 'them',
  });
  const [isOpen, setOpen] = useState(start.replaces);
  const [secondOwner, setSecondOwner] = useState(false);
  // The fields hold what's typed themselves: a new round puts new values into them.
  const [round, setRound] = useState(0);
  const [state, action] = useSend(async (now: FormState, data: FormData) => {
    for (const [name, value] of Object.entries(typed)) if (!data.has(name)) data.set(name, value);
    return sendLeaseAction(lettingId, now, data);
  }, leaseCopy.failed);
  const form = useRef<HTMLFormElement>(null);
  const [closedFor, setClosedFor] = useState<number>();
  const errors = state.errors ?? {};
  const changing = isOpen || TERMS.some((name) => errors[name]);
  const index = useMemo(() => priceIndex(new Map(start.laterMonths)), [start.laterMonths]);

  const notLet = typed.notLet === 'yes';
  const rentCents = amountTyped(typed.rent ?? '');
  const lastCents = amountTyped(typed.lastRent ?? '');
  const setOn = typed.lastSetOn ?? '';
  const lastRent =
    !notLet && lastCents && isDate(setOn) && setOn <= today
      ? { rentCents: lastCents, setOn }
      : null;
  const ending = lastEndings.find((each) => each === typed.ending) ?? null;
  const ask = (given: LastEnding | null) =>
    rentCents && lastRent ? rentAsked(rentCents, lastRent, given, today, index) : null;
  const overWithout = ask(null);
  const asked = ask(ending);
  const over = overWithout && !overWithout.ok ? overWithout.mostCents : null;

  const field = (name: string) => ({
    name,
    defaultValue: typed[name] ?? '',
    error: errors[name],
    autoComplete: 'off',
  });
  const onChange = (event: FormEvent<HTMLFormElement>) => {
    const input = event.target as unknown as HTMLInputElement;
    if (!input.name) return;
    const value = input.type === 'checkbox' && !input.checked ? '' : input.value;
    setTyped((now) => ({ ...now, [input.name]: value }));
  };
  const bringTo = (most: number) => {
    setTyped((now) => ({
      ...now,
      rent: plain(most),
      deposit: plain(Math.min(most, amountTyped(now.deposit ?? '') ?? most)),
      ending: '',
    }));
    setRound((now) => now + 1);
  };

  const now: LeaseTerms = {
    rentCents: rentCents ?? terms.rentCents,
    depositCents: amountTyped(typed.deposit ?? '') ?? terms.depositCents,
    bookingCents: amountTyped(typed.booking ?? '') ?? 0,
    startDate: isDate(typed.start ?? '') ? typed.start! : terms.startDate,
    months: Number(typed.months) || terms.months,
  };
  const landlords = home.from.owner
    ? [{ name: start.ownName, address: typed.address0 ?? '' }]
    : owners.length > 0
      ? owners.map((owner, i) => ({
          name: owner.name,
          address: owner.address ?? typed[`address${i}`] ?? '',
        }))
      : [0, ...(secondOwner ? [1] : [])].map((i) => ({
          name: typed[`name${i}`] ?? '',
          address: typed[`address${i}`] ?? '',
        }));
  const names = owners.map((owner) => owner.name.split(' ')[0]!).join(' and ');

  return (
    <>
      <form
        ref={form}
        action={action}
        noValidate
        onChange={onChange}
        className={formClass}
        key={`${state.attempt ?? 0}-${round}`}
      >
        {changing ? (
          <fieldset className={styles.terms}>
            <legend className="type-heading">{leaseCopy.terms.label}</legend>
            <TextField
              {...field('rent')}
              label={copy.rent}
              prefix="€"
              width="short"
              inputMode="decimal"
            />
            <TextField
              {...field('deposit')}
              label={copy.deposit}
              prefix="€"
              width="short"
              inputMode="decimal"
            />
            <TextField
              {...field('start')}
              label={copy.start}
              type="date"
              width="medium"
              min={today}
            />
            <SelectField
              {...field('months')}
              label={copy.months}
              width="medium"
              options={leaseLengths.map(({ months, label }) => ({ value: String(months), label }))}
            />
            <TextField
              {...field('booking')}
              label={copy.booking}
              prefix="€"
              width="short"
              inputMode="decimal"
              optional
            />
          </fieldset>
        ) : (
          <section className={styles.terms} aria-labelledby="the-lease">
            <h2 id="the-lease" className="type-heading">
              {leaseCopy.terms.label}
            </h2>
            <p>
              {copy.line(
                `${formatEuro(now.rentCents)} a month`,
                formatDate(now.startDate),
                monthsSaid(now.months),
                formatEuro(now.depositCents),
              )}
            </p>
            <div className={styles.quiet}>
              <Button variant="secondary" onClick={() => setOpen(true)}>
                {copy.change}
              </Button>
            </div>
          </section>
        )}

        {notLet ? null : (
          <div className={styles.pair}>
            <TextField
              {...field('lastRent')}
              label={copy.last}
              prefix="€"
              width="short"
              inputMode="decimal"
            />
            <TextField
              {...field('lastSetOn')}
              label={copy.lastSetOn}
              hint={copy.lastSetOnHint}
              type="date"
              width="medium"
              max={today}
            />
          </div>
        )}
        <ChoiceGroup
          name="notLet"
          legend={copy.last}
          hideLegend
          type="checkbox"
          options={[{ value: 'yes', label: copy.notLet }]}
          defaultValue={typed.notLet}
        />
        {over !== null ? (
          <div className={formClass} aria-live="polite">
            {asked?.ok ? null : (
              <Notice tone="warning" title={copy.most(formatEuro(over))}>
                <p>{copy.mostLine}</p>
              </Notice>
            )}
            <ChoiceGroup
              name="ending"
              legend={copy.endingAsk}
              options={lastEndings.map((value) => ({ value, label: copy.endings[value] }))}
              defaultValue={typed.ending}
            />
            {asked?.ok ? null : (
              <Button variant="secondary" fullWidth onClick={() => bringTo(over)}>
                {copy.bringTo(formatEuro(over))}
              </Button>
            )}
          </div>
        ) : null}

        {home.from.owner ? (
          start.needsOwnAddress ? (
            <TextField {...field('address0')} label={copy.yourAddress} />
          ) : null
        ) : owners.length > 0 ? (
          owners.map((owner, i) =>
            owner.address ? null : (
              <TextField
                key={owner.id}
                {...field(`address${i}`)}
                label={copy.address(owner.name)}
              />
            ),
          )
        ) : (
          <fieldset className={styles.terms}>
            <legend className="type-heading">{copy.landlord}</legend>
            {landlords.map((_, i) => (
              <div key={i} className={formClass}>
                <TextField {...field(`name${i}`)} label={copy.name(i === 1)} />
                <TextField
                  {...field(`email${i}`)}
                  label={copy.email(i === 1)}
                  type="email"
                  inputMode="email"
                />
                <TextField
                  {...field(`address${i}`)}
                  label={copy.address(i === 1 ? 'The second owner' : null)}
                />
              </div>
            ))}
            {secondOwner ? null : (
              <div className={styles.quiet}>
                <Button variant="secondary" onClick={() => setSecondOwner(true)}>
                  {copy.addSecond}
                </Button>
              </div>
            )}
          </fieldset>
        )}

        {start.needsAccount ? (
          start.mayAddAccount ? (
            <fieldset className={styles.terms}>
              <legend className="type-heading">{copy.account}</legend>
              <TextField {...field('accountName')} label={copy.accountName} />
              <TextField {...field('iban')} label={copy.iban} />
              {start.needsPhone ? (
                <TextField
                  {...field('phone')}
                  label={copy.phone}
                  type="tel"
                  inputMode="tel"
                  width="medium"
                />
              ) : null}
            </fieldset>
          ) : (
            <Notice tone="info">
              <p>{copy.askAdmin}</p>
            </Notice>
          )
        ) : start.needsPhone && start.mayAddAccount ? (
          <TextField
            {...field('phone')}
            label={copy.phone}
            type="tel"
            inputMode="tel"
            width="medium"
          />
        ) : null}

        <Disclosure
          summary={copy.other}
          open={typed.how === 'paper' || typed.signs === 'me' || undefined}
        >
          <div className={formClass}>
            <ChoiceGroup
              name="how"
              legend={copy.how}
              inline
              options={[
                { value: 'online', label: copy.online },
                { value: 'paper', label: copy.paper },
              ]}
              defaultValue={typed.how}
            />
            {owners.length > 0 ? (
              <ChoiceGroup
                name="signs"
                legend={copy.who}
                inline
                error={errors.signs}
                options={[
                  { value: 'them', label: copy.them(names) },
                  { value: 'me', label: copy.me },
                ]}
                defaultValue={typed.signs}
              />
            ) : null}
            {typed.signs === 'me'
              ? owners.map((owner) => (
                  <FileSlot
                    key={owner.id}
                    name={`authority-${owner.id}`}
                    label={copy.authority(owner.name)}
                    hint={copy.authorityHint}
                    href={
                      owner.letsAgentSign
                        ? `/my-homes/${lettingId}/lease/authority/${owner.id}`
                        : null
                    }
                    most={MOST_BYTES}
                    tooBig={leaseCopy.team.tooBig}
                    failed={leaseCopy.failed}
                    add={addAuthorityAction.bind(null, lettingId, owner.id)}
                    remove={removeAuthorityAction.bind(null, lettingId, owner.id)}
                  />
                ))
              : null}
          </div>
        </Disclosure>

        {errors.form ? <FieldError id="send-error">{errors.form}</FieldError> : null}
        <div className={styles.send}>
          {start.ownLease ? (
            <p className={styles.own}>{copy.which.own}</p>
          ) : (
            <ReadLease
              label={leaseCopy.sign.read}
              document={leaseDocument({
                address: home.home.address,
                landlords,
                agent: home.from.owner
                  ? null
                  : {
                      name: home.from.name,
                      licence: home.from.licence,
                      phone: home.from.phone ?? typed.phone ?? null,
                    },
                tenants: start.tenants,
                terms: now,
              })}
            />
          )}
          <SubmitButton fullWidth pendingLabel={copy.sending}>
            {copy.button}
          </SubmitButton>
        </div>
      </form>
      <ConfirmItsYou
        key={`confirm-${state.attempt ?? 0}`}
        open={state.confirm === 'change_payment_account' && closedFor !== state.attempt}
        action="change_payment_account"
        email={email}
        hasPasskey={hasPasskey}
        onClose={() => setClosedFor(state.attempt)}
        onConfirmed={() => {
          setClosedFor(state.attempt);
          form.current?.requestSubmit();
        }}
      />
    </>
  );
}
