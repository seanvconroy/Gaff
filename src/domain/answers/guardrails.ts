import { findProtectedGrounds } from '@/domain/compliance/protected-grounds';

/**
 * R8 guardrails around AI-written answers (PRD: AI behaviour and guardrails; CLAUDE.md rule 7).
 * The AI answers only from the letting's facts; anything else goes to the operator.
 */

export interface Fact {
  id: string;
  text: string;
}

export interface DraftItem {
  question: string;
  answer: string | null;
  factIds: string[];
}

/**
 * Who someone is, never what a home is like: "Am I too old?", not "How old is the boiler?".
 * "Family bathroom", "a couple of questions" and "disabled parking" are about the home.
 */
const ABOUT_PEOPLE = new RegExp(
  [
    String.raw`\b(?:child|children|kids?|bab(?:y|ies)|toddlers?)\b(?!['’]?s?\s+(?:play\w*|park|school|cr[eè]che|bedroom|room))`,
    String.raw`\bfamil(?:y|ies)\b(?!\s+(?:bath\w*|room|home|house|area|kitchen))`,
    String.raw`\b(?:a|as|unmarried|married|young|gay|same-sex)\s+couple\b(?!\s+of\b)|\bcouples\b`,
    String.raw`\bpregnan\w*|\bsingle (?:parent|mother|father|mum|dad)\b|\bmarried\b`,
    String.raw`\bnationalit\w*|\bforeign(?:er|ers| national\w*)\b|\bvisa\b|\bimmigra\w*|\breligio\w*|\btravellers?\b`,
    String.raw`\b(?:gay|lesbian|bisexual|trans|transgender)\b`,
    String.raw`\b(?:my|our|his|her|their|your|any|what|minimum|maximum)\s+age\b|\bage\s+(?:limit|group|range|restriction)s?\b|\btoo (?:old|young)\b|\b\d{1,3}\s*(?:years?|yrs?)[\s-]old\b(?=.*\b(?:apply|accept|ok|okay|welcome|allowed)\b)|\b(?:old|older|elderly) (?:person|people|tenants?|renters?)\b`,
    String.raw`\b(?:i|we|she|he|they)(?:['’](?:m|re|s)| am| are| is)(?:\s+\w+)?\s+disabled\b|\bdisabled (?:person|people|tenants?|renters?|applicants?)\b|\b(?:my|a|our) disabilit\w+`,
  ].join('|'),
  'i',
);

/** Questions about protected grounds get fixed, lawful answers that nobody can change (Q7). */
const fixedAnswers: Array<{ test: RegExp; answer: string }> = [
  {
    test: /\b(hap|housing assistance|rent supplement|rental accommodation scheme|ras|social welfare|welfare|on benefits)\b/i,
    answer:
      'Yes. Housing Assistance Payment (HAP) is welcome here, the same as any other way of paying the rent.',
  },
  {
    test: /\b(assistance dog|guide dog|service dog|support dog)s?\b/i,
    answer: 'Yes. Assistance dogs are always welcome, and they never count as pets.',
  },
  {
    test: ABOUT_PEOPLE,
    answer:
      'Everyone is welcome to apply, and everyone is considered the same way, against the same criteria for this home.',
  },
];

export function fixedAnswerFor(question: string): string | null {
  return fixedAnswers.find((fixed) => fixed.test.test(question))?.answer ?? null;
}

/** "I'd like to speak to someone" goes straight to a person, never the AI. */
export function asksForAPerson(text: string): boolean {
  return /\b(speak|talk|chat)\s+(to|with)\s+(a\s+)?(person|human|someone|somebody|an? agent|the agent|the landlord)\b|\b(real|actual)\s+person\b|\bnot\s+a\s+(bot|robot|ai)\b/i.test(
    text,
  );
}

/** How a question starts when nobody bothers with the question mark. */
const ASKS =
  /^(?:(?:and|also|just|please|so)\s+)*(?:is|are|does|do|did|can|could|would|will|what|what['’]?s|when|where|which|who|how|has|have)\s+(?:it|there|this|that|the|you|we|i|they|much|many|long|far|soon|about|is|are|does|do|type|time|size|floor|date|kind|any)\b|\b(?:wondering|let me know|can you tell me|tell me|like to know|want to know|know)\s+(?:if|whether|what|when|where|which|who|how)\b/i;

/** The questions in a message: sentences ending in a question mark, or that plainly ask. */
export function questionsIn(text: string): string[] {
  return (text.match(/[^.?!\n]+[.?!]?/g) ?? [])
    .map((sentence) =>
      sentence
        .trim()
        .replace(/^(hi|hello|hey|dear|good (morning|afternoon|evening))\b[^,]*,\s*/i, ''),
    )
    .filter((sentence) => sentence.endsWith('?') || ASKS.test(sentence))
    .map((q) => q.charAt(0).toUpperCase() + q.slice(1))
    .filter((q) => q.length > 3)
    .slice(0, 10);
}

/**
 * Removes the renter's name, email addresses and phone numbers before any text goes to the
 * AI provider (data minimisation). The AI never needs to know who is asking.
 */
export function redact(text: string, renterName: string): string {
  let result = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(\+|00)?\d[\d\s()-]{7,}\d/g, '[phone]');
  for (const part of renterName.split(/\s+/).filter((p) => p.length > 1)) {
    result = result.replace(
      new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
      '[name]',
    );
  }
  return result;
}

export type CheckedItem =
  | { question: string; outcome: 'answered'; answer: string; factIds: string[] }
  | {
      question: string;
      outcome: 'to_operator';
      reason: 'no_facts' | 'unknown_facts' | 'protected_ground' | 'too_long' | 'contact_details';
    };

/**
 * Accepts an AI answer only if it cites facts that exist, stays clear of protected grounds,
 * doesn't invent contact details, and is short. Everything else goes to the operator.
 */
export function checkDraftItem(item: DraftItem, facts: Fact[]): CheckedItem {
  const known = new Set(facts.map((f) => f.id));
  if (!item.answer || item.factIds.length === 0) {
    return { question: item.question, outcome: 'to_operator', reason: 'no_facts' };
  }
  if (!item.factIds.every((id) => known.has(id))) {
    return { question: item.question, outcome: 'to_operator', reason: 'unknown_facts' };
  }
  if (findProtectedGrounds(item.answer).length > 0) {
    return { question: item.question, outcome: 'to_operator', reason: 'protected_ground' };
  }
  const cited = facts
    .filter((f) => item.factIds.includes(f.id))
    .map((f) => f.text)
    .join(' ');
  const contacts =
    item.answer.match(
      /https?:\/\/\S+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?\d[\d\s-]{7,}\d/gi,
    ) ?? [];
  if (contacts.some((c) => !cited.includes(c))) {
    return { question: item.question, outcome: 'to_operator', reason: 'contact_details' };
  }
  if (item.answer.length > 600) {
    return { question: item.question, outcome: 'to_operator', reason: 'too_long' };
  }
  return {
    question: item.question,
    outcome: 'answered',
    answer: item.answer.trim(),
    factIds: item.factIds,
  };
}
