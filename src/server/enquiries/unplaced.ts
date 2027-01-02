import { isNull, ne, or } from 'drizzle-orm';
import { inboundEmails } from '@/db/schema';

/** Waiting emails that belong in Inbox: "Which home?" is asked among their homes instead. */
export const isUnplaced = or(
  isNull(inboundEmails.problem),
  ne(inboundEmails.problem, 'which_home'),
)!;
