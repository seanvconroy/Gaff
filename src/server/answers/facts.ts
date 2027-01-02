import { renterLine, messageArea, withArea } from '@/domain/lettings/location-visibility';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import type { addedHomes as lettings } from '@/db/added-homes';
import { lettingFacts, viewingSessions } from '@/db/schema';
import type { Fact } from '@/domain/answers/guardrails';
import { lettingDetailsParts, NO_SMOKING_INDOORS } from '@/domain/criteria/criteria';
import {
  describeKeyFacts,
  type berRatings,
  type furnishing,
  type parkingOptions,
  type propertyTypes,
} from '@/domain/lettings/new-letting';
import { readMoreFacts, tourLink } from '@/domain/lettings/more-facts';
import { formatDate, formatRent, formatTimeRange } from '@/lib/format';

type Letting = typeof lettings.$inferSelect;

/**
 * R8: everything the AI may answer from, each with an ID it must cite: the key facts, rent,
 * availability, viewing times and criteria, plus the facts and answers the operator added.
 * Nothing about any renter is ever a fact.
 */
export async function factsFor(tx: Tx, letting: Letting): Promise<Fact[]> {
  const facts: Fact[] = [
    { id: 'core:address', text: `Address: ${withArea(renterLine(letting), messageArea(letting))}` },
    { id: 'core:rent', text: `Rent: ${formatRent(letting.monthlyRentCents)}` },
    { id: 'core:available', text: `Available from ${formatDate(letting.availableFrom)}` },
    ...describeKeyFacts({
      propertyType: letting.propertyType as keyof typeof propertyTypes,
      bedrooms: letting.bedrooms,
      bathrooms: letting.bathrooms,
      furnished: letting.furnished as keyof typeof furnishing,
      berRating: letting.berRating as (typeof berRatings)[number],
      parking: letting.parking as keyof typeof parkingOptions | null,
      // M39 (BA-14): en-suites, floor area, floor and lift, heating and the rest, each a fact.
      more: readMoreFacts(letting.moreFacts),
    }).map((fact) => ({
      id: `core:${fact.label.toLowerCase().replace(/\W+/g, '-')}`,
      text: `${fact.label}: ${fact.value}`,
    })),
  ];
  // M44: a tour is a link out, as its own fact, so an answer can point to it.
  const tour = tourLink(readMoreFacts(letting.moreFacts));
  if (tour) facts.push({ id: 'core:tour', text: `Video or virtual tour: ${tour.href}` });
  if (letting.photosUrl) facts.push({ id: 'core:photos', text: `Photos: ${letting.photosUrl}` });
  // UX-MT-3: the letting details in Gaff's own fixed words. The house rule is a term of the
  // tenancy, not something asked of anyone (UX-MT-5), so it is a fact of its own.
  for (const [i, line] of lettingDetailsParts(letting.criteria, false).entries()) {
    facts.push({ id: `core:criteria-${i + 1}`, text: `Criteria for viewing: ${line}` });
  }
  if (letting.noSmokingIndoors) {
    facts.push({ id: 'core:house-rule', text: `House rule: ${NO_SMOKING_INDOORS}` });
  }
  const sessions = await tx
    .select({ startsAt: viewingSessions.startsAt, endsAt: viewingSessions.endsAt })
    .from(viewingSessions)
    .where(eq(viewingSessions.lettingId, letting.id))
    .orderBy(asc(viewingSessions.startsAt));
  if (sessions.length > 0) {
    facts.push({
      id: 'core:viewings',
      text: `Viewing times (renters book after they're invited): ${sessions
        .map((s) => `${formatDate(s.startsAt)}, ${formatTimeRange(s.startsAt, s.endsAt)}`)
        .join('; ')}`,
    });
  }
  const added = await tx
    .select({ id: lettingFacts.id, question: lettingFacts.question, answer: lettingFacts.answer })
    .from(lettingFacts)
    .where(and(eq(lettingFacts.lettingId, letting.id), isNull(lettingFacts.retiredAt)))
    .orderBy(asc(lettingFacts.createdAt));
  for (const fact of added) {
    facts.push({
      id: fact.id,
      text: fact.question ? `Asked: ${fact.question} Answer: ${fact.answer}` : fact.answer,
    });
  }
  return facts;
}
