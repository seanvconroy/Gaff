/**
 * An inbox at Outlook or Gmail that its owner has connected. Gaff can only ever read it: nothing
 * here sends, moves or deletes anything.
 */

/** What signing in gives Gaff: a key that lasts an hour or so, and one that makes the next. */
export interface MailboxKey {
  access: string;
  /** When `access` stops working, in milliseconds. */
  until: number;
  refresh: string;
}

/** The little that is asked about every new email: who from, and when. Never its words. */
export interface ArrivedEmail {
  /** The inbox's own ID for it. */
  ref: string;
  /** Null where the service was asked for the allowed senders alone, and says no more. */
  from: string | null;
  /** Its own Message-ID, where the inbox says it without opening it. */
  messageId: string | null;
}

/** An email Gaff has opened. */
export interface OpenedEmail {
  messageId: string;
  from: string;
  /** The inbox's own service found it really came from who it says. */
  senderProven: boolean;
  replyTo: string | null;
  subject: string;
  text: string;
  receivedAt: Date;
}

export type SignInProblem =
  /** They pressed Cancel, or didn't tick the box. */
  | 'cancelled'
  /** Their organisation lets only its IT person approve an app. */
  | 'needs_it'
  | 'failed';

export interface Mailbox {
  /** Where to send someone to sign in. `shared`: to read an inbox they share, too. */
  signInUrl(input: { state: string; redirectUri: string; shared: boolean }): string;
  /** Where their IT person approves Gaff for everyone, where that exists. */
  approvalUrl: ((input: { state: string; redirectUri: string }) => string) | null;
  /** What coming back without signing in means. */
  problemOf(query: URLSearchParams): SignInProblem;
  /** They signed in: the key, whose account it is, and whether it can have shared inboxes. */
  finishSignIn(input: {
    code: string;
    redirectUri: string;
  }): Promise<{ key: MailboxKey; account: string; mayShare: boolean }>;
  /** A key that works now: the same one, or the next. */
  fresh(key: MailboxKey): Promise<MailboxKey>;
  /**
   * What arrived since a time, oldest first. `shared`: an inbox they share, or null for theirs.
   * `senders`: domains and addresses, where the service can be asked for those alone.
   * `all` is false when there was more than one look takes: the rest comes with the next.
   */
  arrivedSince(
    key: MailboxKey,
    input: { shared: string | null; since: Date; senders: readonly string[] },
  ): Promise<
    { emails: ArrivedEmail[]; all: true } | { emails: ArrivedEmail[]; all: false; to: Date }
  >;
  /** Opens one. Null when it has been deleted since. */
  open(key: MailboxKey, input: { shared: string | null; ref: string }): Promise<OpenedEmail | null>;
  /** Gives the key back, where the service takes it. */
  end(key: MailboxKey): Promise<void>;
}

/** The inbox no longer lets Gaff in: its owner has to sign in again. */
export class MailboxClosed extends Error {
  constructor(reason: string) {
    super(`The inbox is closed to Gaff (${reason})`);
  }
}

/** They signed in without letting Gaff read their email. */
export class NotAllowed extends Error {}
