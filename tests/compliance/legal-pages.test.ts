import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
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
import { allWords, type LegalDocument, linksIn } from '@/copy/legal/types';
import { ASKS_TO_VIEW_PER_DAY } from '@/domain/auth/limits';
import { SESSION_LASTS_DAYS } from '@/domain/auth/session';
import { groundLabels } from '@/domain/compliance/protected-grounds';
import { REPORT_KEPT_DAYS } from '@/domain/homes/report';
import { OFFER_COOKIE } from '@/domain/auth/passkey-offer';
import { PROFILE_NOTICE_DAYS } from '@/domain/profile/retention';
import { BACKSTOP_DAYS } from '@/domain/retention/retention';
import { REPORTS_PER_ADDRESS } from '@/domain/trust/cases';

/**
 * UX-LG-1 to UX-LG-11: Gaff's legal pages say what the product does, and can't drift from it.
 * The words are a first draft for the solicitor; these tests hold what is checkable by a
 * machine: that every cookie the code sets is listed, that every company named is an approved
 * one, that the numbers are the code's own, and that the voice rules hold here as anywhere.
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

  it('its limits are the code’s limits', () => {
    expect(terms).toContain(`up to ${ASKS_TO_VIEW_PER_DAY.max} enquiries a day`);
    expect(terms).toContain(`up to ${REPORTS_PER_ADDRESS.max} reports a day`);
    // Six months to ask for a decision to be looked at again: as long as a case is kept.
    expect(Math.round(REPORT_KEPT_DAYS / 30.5)).toBe(6);
    expect(terms).toContain('within six months of the decision');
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

  it('it says how a listing is reported, decided and appealed', () => {
    for (const id of ['content-rules', 'checks', 'reporting', 'complaints', 'contact']) {
      expect(termsDocument.sections.map((section) => section.id)).toContain(id);
    }
    expect(terms).toContain('Someone who didn’t make the first decision decides it');
  });

  it('the map’s terms are Google’s, and the terms say so', () => {
    const hrefs = linksIn(termsDocument).map((found) => found.href);
    expect(hrefs).toContain('https://maps.google.com/help/terms_maps.html');
    expect(hrefs).toContain('https://policies.google.com/privacy');
  });
});

describe('UX-LG-4, UX-LG-5: the privacy notice', () => {
  const notice = allWords(privacyDocument);

  it('rule 10: names every company that handles details for Gaff, and only approved ones', () => {
    expect(providers.map((provider) => provider.name).sort()).toEqual(
      [
        'Amazon Web Services (Amazon Bedrock)',
        'Apple',
        'Autoaddress',
        'Google',
        'Resend',
        'Sinch',
        'Stripe (Stripe Identity)',
        'Supabase',
        'Vercel',
      ].sort(),
    );
    for (const provider of providers) expect(notice, provider.name).toContain(provider.name);
  });

  it('says where each company is, so a transfer outside the EEA is never unnamed', () => {
    for (const provider of providers) {
      expect(provider.where.length, provider.name).toBeGreaterThan(5);
      if (/United States|US company/.test(provider.where)) {
        expect(provider.where, provider.name).toMatch(
          /Data Privacy Framework|standard contractual clauses/,
        );
      }
    }
  });

  it('has what GDPR Article 13 asks a notice to have', () => {
    const ids = privacyDocument.sections.map((section) => section.id);
    for (const id of [
      'who',
      'what-we-keep',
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

  it('rule 9: its periods are the code’s own', () => {
    expect(notice).toContain(`${SESSION_LASTS_DAYS} days after you last used Gaff on that device`);
    expect(notice).toContain(`We email you ${PROFILE_NOTICE_DAYS} days before`);
    expect(notice).toContain('Six months after the decision');
  });

  it('rule 3: says the protected grounds are never asked about or worked out', () => {
    expect(notice).toContain('We don’t ask, and we don’t work it out');
    expect(notice).toContain('Housing Assistance Payment');
  });

  it('Q30, Q64, Q69: keeps what the earlier notice said about Google, Apple and search near you', () => {
    expect(notice).toContain('Hide My Email');
    expect(notice).toContain('“Continue as …”');
    expect(notice).toContain('Your browser is never asked for your location');
  });

  it('there is no analytics or advertising vendor to name', () => {
    const packages = readFileSync('package.json', 'utf8');
    expect(packages).not.toMatch(/analytics|gtag|posthog|plausible|segment|hotjar|sentry/i);
    expect(notice).toContain('There are no advertising or analytics cookies on Gaff');
  });
});

describe('UX-LG-6: the cookies page lists every cookie the code sets', () => {
  const listed = gaffCookies.map((cookie) => cookie.name);
  const covers = (name: string) =>
    listed.some((row) => (row.endsWith('…') ? name.startsWith(row.slice(0, -1)) : row === name));

  it('every cookie name in the code is on the page', () => {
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

  it('every cookie on the page is one the code can set', () => {
    const all = source.map((file) => file.text).join('\n');
    for (const name of listed) {
      if (name.startsWith('better-auth')) continue;
      expect(all, name).toContain(name.replace(/…$/, ''));
    }
  });

  it('says there is no banner because nothing needs consent, and what would change that', () => {
    const page = allWords(cookiesDocument);
    expect(page).toContain('no advertising cookies and no analytics cookies');
    expect(page).toContain('we’ll ask you first');
    expect(page).toContain('g_state');
    expect(page).toContain('gaff-recent-places');
    expect(page).toContain('gaff-opened-search');
    expect(page).toContain('gaff-save-after-sign-in');
  });

  it('nothing in the browser’s storage goes unlisted', () => {
    const keys = new Set<string>();
    for (const { text } of source) {
      if (!/sessionStorage|localStorage/.test(text)) continue;
      for (const found of text.matchAll(/const KEY = '([^']+)'/g)) keys.add(found[1]!);
    }
    for (const key of keys) expect(allWords(cookiesDocument), key).toContain(key);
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

  it('its sub-processors are the companies that handle a lister’s renters, and no others', () => {
    const section = dataProcessing.sections.find((each) => each.id === 'sub-processors')!;
    const listed = section.blocks.flatMap((block) =>
      block.kind === 'table' ? block.rows.map((row) => row[0]) : [],
    );
    expect(listed).toEqual(
      providers.filter((provider) => provider.forListers).map((provider) => provider.name),
    );
    // Google and Apple decide for themselves what they do with a sign-in: not sub-processors.
    expect(listed).not.toContain('Google');
    expect(listed).not.toContain('Apple');
    expect(terms).toContain('at least 30 days before we add or replace one');
  });

  it('rule 9: its deletion dates are the retention job’s', () => {
    expect(terms).toContain('30 days after the letting closes');
    expect(terms).toContain(`${BACKSTOP_DAYS} days after that person last got in touch`);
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
    expect(notice).toContain('A person at Halcyon Lettings makes every decision');
    expect(notice).toContain('deleted automatically 30 days after it’s let or the letting closes');
    expect(notice).toContain(`${BACKSTOP_DAYS} days after you were last in touch`);
    expect(notice).toContain('Data Protection Commission');
  });

  it('names the lister as the one responsible, and Gaff as working for them', () => {
    expect(notice).toContain('Halcyon Lettings is responsible for your details');
    expect(notice).toContain('on Halcyon Lettings’ behalf');
  });
});
