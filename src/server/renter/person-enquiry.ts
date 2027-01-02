import type { RenterAnswers } from '@/domain/criteria/answers';
import { stillToAsk, toldQuestions } from '@/domain/enquiries/told';
import { detailsToKeep } from '@/domain/profile/kept';
import { answersToOffer } from '@/domain/profile/offer-back';
import type { HomePage } from '@/server/answering/page';
import { keepAfter, type PagePerson, personOnRenterPage } from './person';

/**
 * The signed-in person on their own page for a home that started from an enquiry. The same rules
 * as `personOnRenterPage`: it's shown to be theirs first, and it joins their Enquiries.
 */
export function personOnEnquiry(token: string, page: HomePage): Promise<PagePerson | null> {
  return personOnRenterPage(
    token,
    {
      application: page.application,
      organisation: { id: page.home.organisationId },
      letting: { id: page.home.id },
    },
    { attach: true },
  );
}

/** What their profile already says that their enquiry didn't. They see it before it's sent. */
export function offerOnEnquiry(person: PagePerson, page: HomePage, today: string): RenterAnswers {
  const missing = stillToAsk(page.application.answers);
  return answersToOffer(person.kept.answers, missing, today);
}

/** What they've said about this home, kept for the next one while keeping is on. */
export async function keepFromEnquiry(person: PagePerson, page: HomePage): Promise<void> {
  await keepAfter(person, page.application.id, 'answers', toldToKeep(page));
}

/** Only the four answers: a home from an enquiry has nothing else a profile may hold yet. */
export function toldToKeep(page: HomePage) {
  const { answers } = page.application;
  const values = Object.fromEntries(
    toldQuestions.flatMap((question) =>
      answers[question] === undefined ? [] : [[question, answers[question]]],
    ),
  ) as RenterAnswers;
  return detailsToKeep({
    answers: values,
    answersAt: null,
    phone: null,
    smsReminders: false,
    earning: null,
    monthlyIncomeCents: null,
    appliedAt: null,
  });
}
