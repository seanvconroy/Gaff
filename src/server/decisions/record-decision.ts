import type { Tx } from '@/db/client';
import { decisions } from '@/db/schema';
import type {
  DecisionKind,
  LandlordDecisionKind,
  PersonDecision,
} from '@/domain/decisions/person-decision';
import { assertNoPersonalData } from '@/domain/record/personal-data';
import { CONFLICT_MESSAGE, memberAppliedIn } from '@/server/accounts/conflict';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { assertMayActOn, type HomesActedOn, requirePermission } from '@/server/team/permissions';
import { assertStillTheirs, type LandlordVisit } from './landlord-visit';

/**
 * The only file a PersonDecision is created in (ADR-0007). This needs a Member, which only
 * exists for a signed-in person in the request's organisation (src/server/auth/member.ts).
 *
 * UX-AC-14: and that member mustn't have applied for the home themselves. Every decision about
 * a letting comes through here, so this is where that is refused.
 *
 * UX-AG-8, UX-AG-15 (rule 1): and the member must be allowed to act on the letting now: still on
 * the team, and leading it, an admin, or helping with it (src/server/team/permissions.ts). A
 * removed member can make no decision at all.
 */
export async function recordDecision(
  tx: Tx,
  input: {
    member: Member;
    kind: DecisionKind;
    lettingId: string | null;
    basis: Record<string, unknown>;
    /** Which homes it can be made about: one on the old screens, unless this says otherwise. */
    homes?: HomesActedOn;
  },
): Promise<PersonDecision> {
  assertNoPersonalData(`decision.${input.kind}`, input.basis);
  // UX-AC-14 (rule 1): nobody decides anything on a letting they applied for themselves.
  if (input.lettingId && (await memberAppliedIn(tx, input.member, input.lettingId))) {
    throw new UserFacingError(CONFLICT_MESSAGE);
  }
  if (input.lettingId) await assertMayActOn(tx, input.member, input.lettingId, input.homes);
  else await requirePermission(input.member, 'make_decisions', tx);
  const [row] = await tx
    .insert(decisions)
    .values({
      organisationId: input.member.organisationId,
      lettingId: input.lettingId,
      kind: input.kind,
      decidedBy: input.member.userId,
      basis: input.basis,
    })
    .returning({ id: decisions.id });
  if (!row) throw new Error('Could not record the decision');
  return {
    id: row.id,
    kind: input.kind,
    organisationId: input.member.organisationId,
    lettingId: input.lettingId,
    decidedBy: { type: 'member', userId: input.member.userId },
  } as PersonDecision;
}

/**
 * A landlord's own decision, made on their private link and recorded as theirs, never as the
 * agent's. It needs a LandlordVisit, which only their link makes, and the link is checked again
 * here: stopped a moment ago, or the home given to another landlord since, and it's refused.
 */
export async function recordLandlordDecision(
  tx: Tx,
  input: { visit: LandlordVisit; kind: LandlordDecisionKind; basis: Record<string, unknown> },
): Promise<PersonDecision> {
  const { visit, kind, basis } = input;
  assertNoPersonalData(`decision.${kind}`, basis);
  await assertStillTheirs(tx, visit);
  const [row] = await tx
    .insert(decisions)
    .values({
      organisationId: visit.organisationId,
      lettingId: visit.lettingId,
      kind,
      decidedByLandlordId: visit.landlordId,
      basis,
    })
    .returning({ id: decisions.id });
  if (!row) throw new Error('Could not record the decision');
  return {
    id: row.id,
    kind,
    organisationId: visit.organisationId,
    lettingId: visit.lettingId,
    decidedBy: { type: 'landlord', landlordId: visit.landlordId },
  } as PersonDecision;
}
