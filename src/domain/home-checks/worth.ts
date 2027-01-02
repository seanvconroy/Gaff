import type { DocumentFlag } from '@/domain/documents/flags';
import type { RefereeDoubt } from './references';

/** What is looked at, of what came back about one adult. */
export interface CameBack {
  identity: { differs: boolean };
  pay: { papers: ReadonlyArray<{ flags: readonly DocumentFlag[]; typedIn: boolean }> };
  reference: {
    said: { denies: boolean } | null;
    doubts: readonly RefereeDoubt[];
  };
}

/** Whether a person should look twice, and never more than that: nothing is held up by it. */
export const isWorthChecking = {
  identity: ({ identity }: CameBack) => identity.differs,
  pay: ({ pay }: CameBack) => pay.papers.some((paper) => paper.typedIn || paper.flags.length > 0),
  reference: ({ reference }: CameBack) =>
    reference.said?.denies === true || (reference.said !== null && reference.doubts.length > 0),
};
