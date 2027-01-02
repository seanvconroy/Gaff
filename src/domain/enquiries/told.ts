import type { RenterAnswers } from '@/domain/criteria/answers';
import { formatDayAndMonth } from '@/lib/format';

/**
 * What a renter has told whoever is letting a home, on the new letting side: how many are moving
 * in, from when, for how long, and whether they have pets. What their enquiry already said is
 * carried over, and only the rest is asked, one tap each. Nothing here sorts or judges anyone.
 */
export const toldQuestions = ['stayMonths', 'moveInDate', 'occupants', 'hasPets'] as const;
export type ToldQuestion = (typeof toldQuestions)[number];

/** What's still to ask, in the order it's asked. */
export function stillToAsk(answers: RenterAnswers | null | undefined): ToldQuestion[] {
  return toldQuestions.filter((question) => answers?.[question] === undefined);
}

/** "Longer" is kept as three years, the longest a lister can ask for. */
export const stays = [
  { months: 9, label: 'Less than a year', said: 'less than a year' },
  { months: 12, label: 'A year', said: 'a year' },
  { months: 24, label: 'Two years', said: 'two years' },
  { months: 36, label: 'Longer', said: 'three years or more' },
] as const;

/** "6 or more" is kept as six. */
export const MOST_PEOPLE = 6;

const peopleSaid = (n: number) =>
  n >= MOST_PEOPLE ? `${MOST_PEOPLE} or more people` : n === 1 ? '1 person' : `${n} people`;

function staySaid(months: number): string {
  if (months < 12) return stays[0].said;
  return stays.findLast((stay) => stay.months <= months)!.said;
}

/** "Two years": an answer kept on its own, as a profile shows it. */
export const stayKept = (months: number) => {
  const said = staySaid(months);
  return said[0]!.toUpperCase() + said.slice(1);
};

/** As soon as they can is kept as the day they said it, so a day that has come says that. */
const moveSaid = (date: string, today: string) =>
  date <= today ? 'as soon as possible' : formatDayAndMonth(date);

/** "2 people · 1 March · two years · a pet". Null where they haven't said anything yet. */
export function toldLine(
  answers: RenterAnswers | null | undefined,
  today: string,
  options: { sayNoPets?: boolean } = {},
): string | null {
  const { occupants, moveInDate, stayMonths, hasPets } = answers ?? {};
  const parts = [
    occupants === undefined ? null : peopleSaid(occupants),
    moveInDate === undefined ? null : moveSaid(moveInDate, today),
    stayMonths === undefined ? null : staySaid(stayMonths),
    hasPets ? 'a pet' : hasPets === false && options.sayNoPets ? 'no pets' : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export interface ToldChoice {
  value: string;
  label: string;
}

/** The first of each of the next three months, as "2027-03-01". */
function nextMonths(today: string): string[] {
  const [year, month] = today.split('-').map(Number) as [number, number];
  return [1, 2, 3].map((ahead) => {
    const at = new Date(Date.UTC(year, month - 1 + ahead, 1));
    return at.toISOString().slice(0, 10);
  });
}

/** The taps that answer a question. A move-in date can also be picked from a calendar. */
export function choicesFor(question: ToldQuestion, today: string): ToldChoice[] {
  switch (question) {
    case 'stayMonths':
      return stays.map(({ months, label }) => ({ value: String(months), label }));
    case 'moveInDate':
      return [
        { value: today, label: 'As soon as possible' },
        ...nextMonths(today).map((date) => ({ value: date, label: formatDayAndMonth(date) })),
      ];
    case 'occupants':
      return Array.from({ length: MOST_PEOPLE }, (_, i) => ({
        value: String(i + 1),
        label:
          i === 0
            ? 'Just me'
            : i + 1 === MOST_PEOPLE
              ? `${MOST_PEOPLE} or more`
              : `${i + 1} people`,
      }));
    case 'hasPets':
      return [
        { value: 'no', label: 'No' },
        { value: 'yes', label: 'Yes' },
      ];
  }
}

/** Which of its choices an answer already given is, to mark it where it can be changed. */
export function chosenFor(
  question: ToldQuestion,
  answers: RenterAnswers,
  today: string,
): string | null {
  const { stayMonths, moveInDate, occupants, hasPets } = answers;
  switch (question) {
    case 'stayMonths':
      if (stayMonths === undefined) return null;
      return String(
        (stays.findLast((stay) => stay.months <= Math.max(stayMonths, 9)) ?? stays[0]).months,
      );
    case 'moveInDate':
      return moveInDate === undefined ? null : moveInDate <= today ? today : moveInDate;
    case 'occupants':
      return occupants === undefined ? null : String(Math.min(occupants, MOST_PEOPLE));
    case 'hasPets':
      return hasPets === undefined ? null : hasPets ? 'yes' : 'no';
  }
}

const inAYear = (today: string) => `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;

/** An answer as it was sent, or null where it isn't one of the choices. */
export function readTold(
  question: string,
  value: string,
  today: string,
): { question: ToldQuestion; answers: RenterAnswers } | null {
  const asked = toldQuestions.find((each) => each === question);
  if (!asked) return null;
  if (asked === 'moveInDate') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return null;
    if (value > inAYear(today)) return null;
    return { question: asked, answers: { moveInDate: value < today ? today : value } };
  }
  if (!choicesFor(asked, today).some((choice) => choice.value === value)) return null;
  if (asked === 'hasPets') return { question: asked, answers: { hasPets: value === 'yes' } };
  return { question: asked, answers: { [asked]: Number(value) } };
}

/** What a portal's email said, as answers: nobody is asked for these again. */
export function toldByEnquiry(enquiry: {
  adults: number | null;
  hasPets: boolean | null;
  moveInDate: string | null;
}): RenterAnswers {
  return {
    ...(enquiry.adults === null ? {} : { occupants: Math.min(enquiry.adults, MOST_PEOPLE) }),
    ...(enquiry.hasPets === null ? {} : { hasPets: enquiry.hasPets }),
    ...(enquiry.moveInDate === null ? {} : { moveInDate: enquiry.moveInDate }),
  };
}
