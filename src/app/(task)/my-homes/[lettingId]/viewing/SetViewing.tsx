'use client';

import { useState } from 'react';
import { setViewingCopy as copy } from '@/copy/set-viewing';
import {
  DEFAULT_AT_A_TIME,
  DEFAULT_MINUTES,
  MOST_AT_A_TIME,
  placesIn,
  readTimes,
  slotLengths,
  windows,
} from '@/domain/viewings/times';
import { formatTimeRange } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/Chips';
import { FieldError } from '@/ui/Field';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { formClass } from '@/ui/Form';
import { PickList } from '@/ui/PickList';
import { DateField, TimeField } from '@/ui/Pickers';
import { Sheet } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { invite, move } from './actions';
import styles from './viewing.module.css';

const OTHER = 'other';

interface Person {
  id: string;
  name: string;
  told: string | null;
  ticked: boolean;
}

/** One screen: a day, a time, and a button that says how many people it invites. */
export function SetViewing({
  lettingId,
  days,
  suggested,
  today,
  people,
  moving,
}: {
  lettingId: string;
  days: ReadonlyArray<{ value: string; label: string }>;
  suggested: { date: string; window: string };
  today: string;
  people: readonly Person[];
  /** The viewing being moved, and how many have booked it. */
  moving: { id: string; day: string; booked: number } | null;
}) {
  const [state, action] = useSend(
    moving ? move.bind(null, lettingId, moving.id) : invite.bind(null, lettingId),
    copy.failed,
  );
  const [day, setDay] = useState(suggested.date);
  const [date, setDate] = useState('');
  const [window, setWindow] = useState(suggested.window);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [minutes, setMinutes] = useState(String(DEFAULT_MINUTES));
  const [atATime, setAtATime] = useState(String(DEFAULT_AT_A_TIME));
  const [changing, setChanging] = useState(false);
  const [seeing, setSeeing] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(
    () => new Set(people.filter((person) => person.ticked).map((person) => person.id)),
  );
  const values = {
    date: day === OTHER ? date : day,
    window: window === OTHER ? '' : window,
    start: window === OTHER ? start : '',
    end: window === OTHER ? end : '',
    minutes,
    atATime,
  };
  const read = readTimes(values, new Date());
  const places = read.ok ? placesIn(read.times) : 0;
  const invited = read.ok ? Math.min(places, ticked.size) : ticked.size;
  const errors = state.errors ?? {};

  return (
    <>
      <FlowShell
        leave={{ kind: 'close', href: '/my-homes' }}
        form={{ action, noValidate: true }}
        primary={
          <SubmitButton fullWidth="phone" pendingLabel={copy.sending}>
            {moving ? copy.move.button : people.length > 0 ? copy.invite(invited) : copy.add}
          </SubmitButton>
        }
      >
        <FlowTitle
          title={moving ? copy.move.title(moving.day) : copy.title}
          lead={moving ? copy.move.lead(moving.booked) : undefined}
        />
        {Object.entries(values).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {people.map((person) => (
          <input key={person.id} type="hidden" name="shown" value={person.id} />
        ))}
        {[...ticked].map((id) => (
          <input key={id} type="hidden" name="who" value={id} />
        ))}
        <div className={formClass}>
          <div className={styles.choice}>
            <Chips
              name="day-choice"
              legend={copy.day}
              wrap
              defaultValue={day}
              options={[...days, { value: OTHER, label: copy.anotherDay }]}
              onChange={(event) => setDay(event.target.value)}
              error={day === OTHER ? undefined : errors.date}
            />
            {day === OTHER ? (
              <DateField
                name="another-day"
                label={copy.anotherDay}
                min={today}
                value={date}
                onChange={setDate}
                error={errors.date}
              />
            ) : null}
          </div>
          <div className={styles.choice}>
            <Chips
              name="time-choice"
              legend={copy.time}
              wrap
              defaultValue={window}
              options={[
                ...windows.map(({ value, label }) => ({ value, label })),
                { value: OTHER, label: copy.anotherTime },
              ]}
              onChange={(event) => setWindow(event.target.value)}
              error={window === OTHER ? undefined : errors.start}
            />
            {window === OTHER ? (
              <div className={styles.times}>
                <TimeField
                  name="another-start"
                  label={copy.from}
                  value={start}
                  onChange={setStart}
                  error={errors.start}
                  fill
                />
                <TimeField
                  name="another-end"
                  label={copy.to}
                  value={end}
                  onChange={setEnd}
                  error={errors.end}
                  fill
                />
              </div>
            ) : null}
          </div>
        </div>
        {changing ? (
          <div className={styles.each}>
            <Stepper
              name="each"
              label={copy.minutes}
              steps={slotLengths.map((n) => ({ value: String(n), label: `${n} minutes` }))}
              defaultValue={minutes}
              fewer={`${copy.fewer}: ${copy.minutes}`}
              more={`${copy.more}: ${copy.minutes}`}
              onChange={setMinutes}
            />
            <Stepper
              name="at-a-time"
              label={copy.atATime}
              steps={Array.from({ length: MOST_AT_A_TIME }, (_, i) => ({
                value: String(i + 1),
                label: i === 0 ? '1 person' : `${i + 1} people`,
              }))}
              defaultValue={atATime}
              fewer={`${copy.fewer}: ${copy.atATime}`}
              more={`${copy.more}: ${copy.atATime}`}
              onChange={setAtATime}
            />
          </div>
        ) : (
          <div className={styles.line}>
            <p>
              {copy.length(
                read.ok ? formatTimeRange(read.times.startsAt, read.times.endsAt) : null,
                Number(minutes),
                Number(atATime),
              )}
            </p>
            <button type="button" className={styles.link} onClick={() => setChanging(true)}>
              {copy.change}
            </button>
          </div>
        )}
        {people.length > 0 ? (
          <div className={styles.line}>
            <p>{copy.order}</p>
            <button
              type="button"
              className={styles.link}
              aria-haspopup="dialog"
              onClick={() => setSeeing(true)}
            >
              {copy.who}
            </button>
          </div>
        ) : null}
        {moving ? (
          <SubmitButton variant="quiet" name="intent" value="off">
            {copy.move.cancel}
          </SubmitButton>
        ) : null}
        {errors.form ? <FieldError id="form-error">{errors.form}</FieldError> : null}
      </FlowShell>
      <Sheet
        open={seeing}
        onClose={() => setSeeing(false)}
        title={copy.whoTitle}
        description={copy.whoHint}
        footer={
          <Button variant="primary" fullWidth onClick={() => setSeeing(false)}>
            {copy.done}
          </Button>
        }
      >
        <PickList
          name="seen"
          legend={copy.whoTitle}
          hideLegend
          groups={[
            {
              items: people.map((person) => ({
                value: person.id,
                label: person.name,
                meta: person.told,
                defaultChecked: ticked.has(person.id),
              })),
            },
          ]}
          onChange={setTicked}
        />
      </Sheet>
    </>
  );
}
