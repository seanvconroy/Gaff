/**
 * An inbox someone connects so its enquiries reach Gaff by themselves. Gaff looks for new email
 * every minute and opens only what came from Daft, MyHome or the address the agency's own
 * website sends from. Everything else it never opens.
 */
export const mailboxProviders = ['outlook', 'gmail'] as const;
export type MailboxProviderKey = (typeof mailboxProviders)[number];

export function isMailboxProvider(value: unknown): value is MailboxProviderKey {
  return typeof value === 'string' && (mailboxProviders as readonly string[]).includes(value);
}

export const mailboxNames: Record<MailboxProviderKey, string> = {
  outlook: 'Outlook',
  gmail: 'Gmail',
};

/**
 * `waiting_for_it`: their IT person has to approve it first. `approved`: they have.
 * `choosing`: signed in, and we've asked which inbox. `closed`: it stopped letting us in.
 */
export const mailboxStatuses = [
  'waiting_for_it',
  'approved',
  'choosing',
  'connected',
  'closed',
] as const;
export type MailboxStatus = (typeof mailboxStatuses)[number];

/** The portals' own domains, whose email Gaff opens. */
export const portalDomains = ['daft.ie', 'myhome.ie'] as const;

/** "Daft.ie <noreply@daft.ie>" → "noreply@daft.ie". Null when it isn't one address. */
export function bareAddress(header: string): string | null {
  const inside = /<([^<>]+)>\s*$/.exec(header)?.[1] ?? header;
  const address = inside.trim().toLowerCase();
  return /^[^\s@<>"]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address) ? address : null;
}

const domainOf = (address: string) => address.slice(address.lastIndexOf('@') + 1);

const within = (domain: string, of: string) => domain === of || domain.endsWith(`.${of}`);

/** Whether Gaff may open an email from this sender. Any doubt, and it stays shut. */
export function mayOpen(from: string, websiteSender: string | null): boolean {
  const address = bareAddress(from);
  if (!address) return false;
  return (
    portalDomains.some((portal) => within(domainOf(address), portal)) || address === websiteSender
  );
}

/**
 * Whether the service that holds the inbox found that an email really came from the domain it
 * says it's from, by the first `Authentication-Results` header: the one it added itself, above
 * anything the sender wrote. DKIM or DMARC for that domain, or SPF, which means something here
 * because the email came straight to this inbox.
 */
export function provenSender(headers: ReadonlyArray<[string, string]>, from: string): boolean {
  const address = bareAddress(from);
  const results = headers.find(([name]) => name.toLowerCase() === 'authentication-results')?.[1];
  if (!address || !results) return false;
  const sender = domainOf(address);
  const isSenders = (domain: string | undefined) =>
    domain !== undefined && (within(domain, sender) || within(sender, domain));
  return results
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .split(';')
    .some((part) => {
      const named = (key: string) =>
        new RegExp(
          `\\b${key.replace('.', '\\.')}=["']?(?:[^\\s@"']*@)?([a-z0-9.-]+\\.[a-z]{2,})`,
        ).exec(part)?.[1];
      if (/\bdmarc=pass\b/.test(part)) return isSenders(named('header.from'));
      if (/\bdkim=pass\b/.test(part)) return isSenders(named('header.d') ?? named('header.i'));
      if (/\bspf=pass\b/.test(part)) return isSenders(named('smtp.mailfrom'));
      return false;
    });
}

/** Microsoft's own accounts (outlook.com, hotmail.com): they have no shared inboxes. */
export const PERSONAL_MICROSOFT_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

/** How far back each look reaches, for an email the inbox was slow to show. */
export const OVERLAP_MS = 10 * 60 * 1000;

/** Where a look starts: a little before the last one ended, and never before they connected. */
export function lookFrom(mailbox: { readTo: Date; connectedAt: Date }): Date {
  return new Date(Math.max(mailbox.readTo.getTime() - OVERLAP_MS, mailbox.connectedAt.getTime()));
}
