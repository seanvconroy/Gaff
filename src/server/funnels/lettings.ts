import { sql } from 'drizzle-orm';
import { withSystem } from '@/db/client';
import { formatDuration, formatShare } from '@/domain/funnels/report';
import type { Staff } from '@/server/auth/staff';

/** One of the numbers that say whether lettings that start from an enquiry are working. */
export interface LettingNumber {
  label: string;
  /** Null until there is something to count. */
  value: string | null;
  /** What it was worked out from: "of 40 enquiries". */
  of: string;
}

type Row = Record<
  | 'reply_seconds'
  | 'replies'
  | 'set_aside'
  | 'emails'
  | 'wanted_to_view'
  | 'renters'
  | 'missed'
  | 'marked'
  | 'for_a_person'
  | 'questions'
  | 'days_to_keys'
  | 'keys',
  string | number | null
>;

/**
 * The six numbers, across every organisation, from events alone: codes, IDs and times, and only
 * totals leave here. An enquiry that waited for somebody to switch the home on isn't a slow
 * reply, so the reply is timed for those that came once it was on. Whether someone came is the
 * last thing said about it, as the lister's own tick comes after the renter's word.
 */
export async function lettingNumbers(
  _staff: Staff,
  /** Tests only: one organisation's. */
  onlyOrganisationId: string | null = null,
): Promise<LettingNumber[]> {
  const counted = onlyOrganisationId ? sql`e.organisation_id = ${onlyOrganisationId}` : sql`true`;
  const { rows } = await withSystem((tx) =>
    tx.execute<Row>(sql`
      with home as (
        select id from lettings where origin = 'enquiry' or answering is not null
      ), happened as (
        select e.* from events e join home on home.id = e.letting_id where ${counted}
      ), renter as (
        select data->>'applicationId' as id, letting_id, min(occurred_at) as at
        from happened where type = 'enquiry.received' group by 1, 2
      ), reply as (
        select extract(epoch from min(sent.occurred_at) - renter.at) as seconds
        from renter
        join happened sent on sent.type = 'message.sent' and sent.data->>'kind' = 'first_letter'
          and sent.data->>'applicationId' = renter.id
        where exists (
          select 1 from happened switched
          where switched.type = 'letting.answering_changed' and switched.data->>'answering' = 'on'
            and switched.letting_id = renter.letting_id and switched.occurred_at <= renter.at
        )
        group by renter.id, renter.at
      ), aside as (
        select distinct e.data->>'inboundEmailId' as id from events e
        join organisations o on o.id = e.organisation_id and o.new_letting_since <= e.occurred_at
        where ${counted} and e.type = 'email.needs_attention' and e.data->>'problem' in
          ('no_contact_email', 'sender_unproven', 'which_home', 'no_matching_letting')
      ), came as (
        select distinct on (data->>'bookingId')
          coalesce(data->>'attended', data->>'came')::boolean as came
        from happened where type in ('viewing.attendance_marked', 'viewing.said_came')
        order by data->>'bookingId', occurred_at desc, id desc
      ), asked as (
        select data->>'answer' as answer from happened where type = 'question.asked'
      ), finished as (
        select extract(epoch from min(given.occurred_at) - (
          select min(slot.starts_at) from viewing_slots slot where slot.letting_id = given.letting_id
        )) / 86400 as days
        from happened given where given.type = 'lease.keys' group by given.letting_id
      )
      select
        (select percentile_cont(0.5) within group (order by seconds) from reply) as reply_seconds,
        (select count(*) from reply) as replies,
        (select count(*) from aside) as set_aside,
        (select count(*) from aside) + (
          select count(*) from happened where type in ('enquiry.received', 'enquiry.repeated')
        ) as emails,
        (select count(*) from renter where exists (
          select 1 from happened v
          where v.type = 'viewing.asked_for' and v.data->>'applicationId' = renter.id
        )) as wanted_to_view,
        (select count(*) from renter) as renters,
        (select count(*) from came where not came) as missed,
        (select count(*) from came) as marked,
        (select count(*) from asked where answer = 'person') as for_a_person,
        (select count(*) from asked) as questions,
        (select percentile_cont(0.5) within group (order by days) from finished) as days_to_keys,
        (select count(days) from finished) as keys
    `),
  );
  const row = rows[0]!;
  const n = (key: keyof Row) => Number(row[key] ?? 0);
  const share = (part: keyof Row, whole: keyof Row) =>
    n(whole) === 0 ? null : formatShare(n(part) / n(whole));
  const of = (key: keyof Row, one: string, more = `${one}s`) =>
    `of ${n(key)} ${n(key) === 1 ? one : more}`;
  const days = Math.max(0, Math.round(n('days_to_keys')));
  return [
    {
      label: 'From an enquiry arriving to the reply',
      value: n('replies') === 0 ? null : formatDuration(n('reply_seconds') * 1000),
      of: of('replies', 'reply', 'replies'),
    },
    {
      label: 'Enquiries set aside because we couldn’t read them',
      value: share('set_aside', 'emails'),
      of: of('emails', 'enquiry', 'enquiries'),
    },
    {
      label: 'Renters who asked to view',
      value: share('wanted_to_view', 'renters'),
      of: of('renters', 'renter'),
    },
    { label: 'No-shows', value: share('missed', 'marked'), of: of('marked', 'viewing') },
    {
      label: 'Questions a person had to answer',
      value: share('for_a_person', 'questions'),
      of: of('questions', 'question'),
    },
    {
      label: 'From the first viewing to the keys',
      value: n('keys') === 0 ? null : `${days} day${days === 1 ? '' : 's'}`,
      of: of('keys', 'letting'),
    },
  ];
}
