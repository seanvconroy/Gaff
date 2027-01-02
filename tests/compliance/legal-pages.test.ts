import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  browserStorage,
  cookiesDocument,
  dataProcessingDocument,
  gaffCookies,
  legalLinks,
  listerNoticeIntro,
  listerNoticeSections,
  missingCompanyDetails,
  privacyDocument,
  providers,
  termsDocument,
} from '@/copy/legal';
import { reachGaff, whoWeAre } from '@/copy/legal/company';
import { cookieNeeds } from '@/copy/legal/cookies';
import { providerKinds } from '@/copy/legal/providers';
import { allWords, type LegalDocument, linksIn } from '@/copy/legal/types';
import { groundLabels } from '@/domain/compliance/protected-grounds';
import { OFFER_COOKIE } from '@/domain/auth/passkey-offer';

/**
 * UX-LG-1 to UX-LG-11: Gaff's legal pages. They are general on purpose (Q73, 16 December 2026):
 * they don't list each cookie, company or period. These tests hold what the general words still
 * promise: that every cookie the code sets is one of the needs the cookies page names, that every
 * company Gaff uses is approved and of a kind the pages name, that a transfer outside the EEA is
 * said whenever there is one, that the product rules are stated, and that the voice rules hold.
 */
const dataProcessing = dataProcessingDocument({ personal: 30, recordMonths: 12 });
const documents: LegalDocument[] = [
  termsDocument,
  privacyDocument,
  cookiesDocument,
  dataProcessing,
];
const listerNotice: LegalDocument = {
  path: '/privacy/halcyon-lettings',
  title: 'How we use your details',
  linkLabel: 'Privacy',
  description: '',
  updated: '2026-12-15',
  intro: [listerNoticeIntro('Halcyon Lettings')],
  sections: listerNoticeSections({ name: 'Halcyon Lettings', days: 30, recordMonths: 12 }),
};
const everything = [...documents, listerNotice];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}
const source = sourceFiles('src').map((file) => ({ file, text: readFileSync(file, 'utf8') }));

describe('UX-LG-1: every legal page is a document people can find their way in', () => {
  it.each(everything)('$path has a date, and sections with links of their own', (document) => {
    expect(document.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(document.sections.length).toBeGreaterThan(3);
    const ids = document.sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z-]*$/);
    for (const section of document.sections) expect(section.blocks.length).toBeGreaterThan(0);
  });

  it.each(documents)('$path opens with a short version', (document) => {
    expect(document.summary?.points.length).toBeGreaterThanOrEqual(3);
  });

  it('a link inside Gaff goes to a page that exists, and to a section that exists', () => {
    const pages = new Map<string, LegalDocument>(documents.map((d) => [d.path, d]));
    const others = ['/map-and-place-data'];
    for (const document of everything) {
      for (const { href } of linksIn(document)) {
        if (!href.startsWith('/')) continue;
        const [path, anchor] = href.split('#') as [string, string | undefined];
        const target = pages.get(path);
        expect(
          target !== undefined || others.includes(path),
          `${document.path} links to ${href}`,
        ).toBe(true);
        if (anchor && target) {
          expect(
            target.sections.map((s) => s.id),
            `${document.path} links to ${href}`,
          ).toContain(anchor);
        }
      }
    }
  });

  it('UX-LG-9: the links to them are the same three everywhere, in one order', () => {
    expect(legalLinks.map((item) => item.href)).toEqual(['/terms', '/privacy', '/cookies']);
  });
});

describe('The voice rules hold on the legal pages too', () => {
  it.each(everything)('$path has no exclamation marks, shouting or filler', (document) => {
    const words = allWords(document);
    expect(words).not.toContain('!');
    expect(words).not.toMatch(/\bplease note\b|\bhereby\b|\bherein\b|\bthereof\b|\bshall\b/i);
    // Straight quotes are a sign the words were pasted, not written for Gaff.
    expect(words).not.toMatch(/[A-Za-z]'[a-z]/);
    expect(words).not.toMatch(/\b[A-Z]{6,}\b/);
  });

  it.each(everything)('$path never prints a missing value', (document) => {
    expect(allWords(document)).not.toMatch(/\bnull\b|\bundefined\b|NaN|\[object/);
  });
});

describe('UX-LG-2: who runs Gaff, typed once', () => {
  it('says the details will be there, and invents none, until the founders give them', () => {
    const missing = missingCompanyDetails();
    if (missing.length === 0) return;
    const said = [...whoWeAre(), ...reachGaff('legal')].map((block) =>
      block.kind === 'p' ? allWords({ ...termsDocument, intro: [block.text], sections: [] }) : '',
    );
    expect(said.join(' ')).toContain('before Gaff opens to everyone');
    expect(said.join(' ')).not.toMatch(/@gaff\.ie|Limited/);
  });

  it('with the details given, the terms name the company, its number and its office', () => {
    const company = {
      legalName: 'Example Lettings Software Limited',
      companyNumber: '700001',
      registeredOffice: '1 Example Street, Dublin 2',
      vatNumber: null,
      helpEmail: 'help@example.test',
      privacyEmail: 'privacy@example.test',
      legalEmail: null,
    };
    expect(missingCompanyDetails(company)).toEqual(['legalEmail']);
    const who = whoWeAre(company)[0]!;
    expect(who.kind === 'p' && who.text).toEqual([
      'Gaff is run by Example Lettings Software Limited, a company registered in Ireland with number 700001. Its registered office is 1 Example Street, Dublin 2.',
    ]);
    // Legal notices fall back to the help address; privacy requests have their own.
    expect(JSON.stringify(reachGaff('legal', company))).toContain('mailto:help@example.test');
    expect(JSON.stringify(reachGaff('privacy', company))).toContain('mailto:privacy@example.test');
  });
});

describe('UX-LG-3: the terms say what the product does', () => {
  const terms = allWords(termsDocument);

  it('rule 4, rule 5: renters never pay Gaff, and Gaff never holds money', () => {
    expect(terms).toContain('Renters never pay Gaff');
    expect(terms).toContain('each no more than one month’s rent');
    expect(terms).toContain('Gaff never takes, holds or passes on a deposit or rent');
  });

  it('rule 1, rule 6: an AI assistant says so, and a person decides', () => {
    expect(terms).toContain('It says it’s an AI assistant in its first message');
    expect(terms).toContain(
      'It never decides who views a home, who is offered it or what is signed',
    );
  });

  it('rule 3: it names every protected ground a lister may not use', () => {
    for (const ground of [
      'gender',
      'civil status',
      'family status',
      'sexual orientation',
      'religion',
      'age',
      'disability',
      'race',
      'nationality',
      'Traveller community',
      'Housing Assistance Payment',
      'rent supplement',
      'social welfare payment',
    ]) {
      expect(terms, ground).toContain(ground);
    }
    // The list above is the code's own: a ground added there is added to the terms.
    expect(Object.keys(groundLabels).length).toBeLessThanOrEqual(11);
  });

  it('DSA article 20: a decision can be appealed for at least six months, to someone else', () => {
    expect(terms).toContain('within six months of the decision');
    expect(terms).toContain('Someone who didn’t make the first decision decides it');
  });

  it('Q67: it says how search results are ordered, and that nobody can pay to be higher', () => {
    const order = termsDocument.sections.find((section) => section.id === 'search-order');
    expect(order).toBeDefined();
    expect(terms).toContain('Nobody can pay to be higher in the results');
    expect(terms).toContain('Nothing about you changes the order');
  });

  it('Q46: it carries what the screens no longer say', () => {
    expect(terms).toContain(
      'you only add photos, floor plans and words that you own or have permission to use',
    );
    expect(terms).toContain('ring the lister and check the bank details');
  });

  it('it says how a listing is checked, reported and decided, and where to complain', () => {
    for (const id of ['content-rules', 'checks', 'complaints', 'contact']) {
      expect(termsDocument.sections.map((section) => section.id)).toContain(id);
    }
    expect(terms).toContain('only a person decides');
    expect(terms).toContain('Anyone can report a listing');
  });

  it('the map’s terms are Google’s, and the terms say so', () => {
    const hrefs = linksIn(termsDocument).map((found) => found.href);
    expect(hrefs).toContain('https://maps.google.com/help/terms_maps.html');
    expect(hrefs).toContain('https://policies.google.com/privacy');
  });
});

describe('UX-LG-4, UX-LG-5: the privacy notice', () => {
  const notice = allWords(privacyDocument);

  it('rule 10: every company Gaff uses is an approved one', () => {
    expect(providers.map((provider) => provider.name).sort()).toEqual(
      [
        'Amazon Web Services (Amazon Bedrock)',
        'Apple',
        'Autoaddress',
        'DocuSeal',
        'Google',
        'Microsoft',
        'Resend',
        'Sinch',
        'Stripe (Stripe Identity)',
        'Supabase',
        'Vercel',
      ].sort(),
    );
  });

  it('names every kind of company that handles details for Gaff, and offers the list', () => {
    for (const provider of providers) {
      for (const kind of provider.kinds)
        expect(notice, provider.name).toContain(providerKinds[kind]);
    }
    expect(notice).toContain('You can ask us for the current list of the companies we use');
  });

  it('says what makes a transfer outside the EEA lawful, for every company outside it', () => {
    for (const provider of providers) {
      expect(provider.where.length, provider.name).toBeGreaterThan(3);
      if (/United States|US company/.test(provider.where)) {
        expect(provider.where, provider.name).toMatch(
          /Data Privacy Framework|standard contractual clauses/,
        );
      }
    }
    expect(notice).toContain('EU–US Data Privacy Framework');
    expect(notice).toContain('standard contractual clauses');
  });

  it('has what GDPR Article 13 asks a notice to have', () => {
    const ids = privacyDocument.sections.map((section) => section.id);
    for (const id of [
      'who',
      'what-we-keep',
      'why',
      'where-from',
      'ai',
      'who-sees',
      'transfers',
      'retention',
      'your-rights',
      'must-give',
      'contact',
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(notice).toContain('Data Protection Commission');
    expect(notice).toContain('Legal basis');
  });

  it('rule 9: details are deleted by the system itself', () => {
    expect(notice).toContain('deleted automatically, by the system itself');
  });

  it('rule 1, rule 3: a person decides, and the protected grounds are never asked about', () => {
    expect(notice).toContain('No decision about you is made by a computer alone');
    expect(notice).toContain('We never ask about, or try to work out');
    expect(notice).toContain('Housing Assistance Payment');
  });

  it('there is no analytics or advertising vendor to name', () => {
    const packages = readFileSync('package.json', 'utf8');
    expect(packages).not.toMatch(/analytics|gtag|posthog|plausible|segment|hotjar|sentry/i);
    expect(notice).toContain('There are no advertising or analytics cookies on Gaff');
  });
});

describe('UX-LG-6: every cookie the code sets is in the record, and is one the page names', () => {
  const listed = gaffCookies.map((cookie) => cookie.name);
  const covers = (name: string) =>
    listed.some((row) => (row.endsWith('…') ? name.startsWith(row.slice(0, -1)) : row === name));
  const page = allWords(cookiesDocument);

  it('every cookie name in the code is in the record', () => {
    // A cookie's name is a string that starts "gaff_" (Gaff's own) or the library's two.
    const names = new Set<string>();
    for (const { text } of source) {
      for (const found of text.matchAll(/['"`](gaff_[a-z_]+)(?:\$\{|['"`=])/g))
        names.add(found[1]!);
    }
    names.add(OFFER_COOKIE);
    names.add('better-auth.session_token');
    // Not cookies: a database function and database names that happen to start the same way.
    for (const other of ['gaff_address_words', 'gaff_test', 'gaff_e2e']) names.delete(other);
    expect(names.size).toBeGreaterThan(8);
    const unlisted = [...names].filter((name) => !covers(name));
    expect(unlisted).toEqual([]);
  });

  it('every cookie in the record is one the code can set', () => {
    const all = source.map((file) => file.text).join('\n');
    for (const name of listed) {
      if (name.startsWith('better-auth')) continue;
      expect(all, name).toContain(name.replace(/…$/, ''));
    }
  });

  it('every cookie is strictly needed, for a need the page names', () => {
    for (const cookie of gaffCookies) expect(page, cookie.name).toContain(cookieNeeds[cookie.need]);
  });

  it('says there is no banner because nothing needs consent, and what would change that', () => {
    expect(page).toContain('There are no advertising cookies and no analytics cookies');
    expect(page).toContain('we’ll ask you first');
  });

  it('nothing in the browser’s storage goes unrecorded', () => {
    const keys = new Set<string>();
    for (const { text } of source) {
      if (!/sessionStorage|localStorage/.test(text)) continue;
      for (const found of text.matchAll(/const KEY = '([^']+)'/g)) keys.add(found[1]!);
    }
    const recorded: string[] = browserStorage.map((entry) => entry.key);
    for (const key of keys) expect(recorded, key).toContain(key);
    expect(page).toContain('browser’s own storage');
  });
});

describe('UX-LG-7: the data processing terms', () => {
  const terms = allWords(dataProcessing);

  it('has each point GDPR Article 28(3) asks of a processor’s contract', () => {
    const ids = dataProcessing.sections.map((section) => section.id);
    for (const id of [
      'details',
      'instructions',
      'confidentiality',
      'security',
      'sub-processors',
      'rights',
      'help',
      'breach',
      'deletion',
      'audit',
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  it('names the kinds of sub-processor, offers the list, and gives notice of a change', () => {
    const subProcessors = providers.filter((provider) => provider.forListers);
    for (const provider of subProcessors) {
      for (const kind of provider.kinds)
        expect(terms, provider.name).toContain(providerKinds[kind]);
    }
    // Google and Apple decide for themselves what they do with a sign-in: not sub-processors.
    expect(subProcessors.map((provider) => provider.name)).not.toContain('Google');
    expect(subProcessors.map((provider) => provider.name)).not.toContain('Apple');
    expect(terms).toContain('We’ll give you the current list on request');
    expect(terms).toContain('at least 30 days before we add or replace one');
  });

  it('rule 9: its deletion dates are the retention job’s', () => {
    expect(terms).toContain('automatically 30 days after the letting closes');
    expect(terms).toContain('kept for 12 months');
  });
});

describe('UX-LG-8: the lister’s notice to renters', () => {
  const notice = allWords(listerNotice);

  it('rule 2: says what each stage collects, and that documents wait until someone is chosen', () => {
    for (const stage of [
      'When you enquire',
      'Before a viewing',
      'If you apply',
      'If you’re chosen, or you’re the backup',
      'If you become the tenant',
    ]) {
      expect(notice, stage).toContain(stage);
    }
    expect(notice).toContain(
      'We don’t ask for documents, bank statements, ID or your PPS number before you’re chosen',
    );
  });

  it('rule 1, rule 9: a person decides, and details go on the retention job’s dates', () => {
    expect(notice).toContain('a person at Halcyon Lettings makes every decision');
    expect(notice).toContain('deleted automatically 30 days after it’s let or the letting closes');
    expect(notice).toContain('Data Protection Commission');
  });

  it('GDPR Article 14: says where details came from when not from the renter', () => {
    expect(notice).toContain('If you enquired on Daft or MyHome');
  });

  it('names the lister as the one responsible, and Gaff as working for them', () => {
    expect(notice).toContain('Halcyon Lettings is responsible for your details');
    expect(notice).toContain('on Halcyon Lettings’ behalf');
  });
});
