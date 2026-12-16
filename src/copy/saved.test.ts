import { describe, expect, it } from 'vitest';
import { findProtectedGrounds } from '@/domain/compliance/protected-grounds';
import { layOutAlertEmail } from './email-layout';
import { savedCopy, searchAlertEmail, searchWords } from './saved';

const APP = 'https://gaff.ie';
const NOW = new Date('2026-11-17T12:00:00Z');
const TOKEN = 'a'.repeat(43);
const SEARCH = 'Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month';

const homes = [
  {
    kind: '2-bed apartment',
    area: 'Greystones',
    rent: '€1,900 a month',
    facts: '2 bed · 1 bath · Apartment',
    where: 'Greystones, Co. Wicklow',
    free: 'Available now',
    url: `${APP}/homes/0a1b2c3d4e5f`,
    photo: `${APP}/media/homes/a/b/preview.jpg`,
  },
  {
    kind: '3-bed house',
    area: 'Greystones',
    rent: '€1,950 a month',
    facts: '3 bed · 2 bath · House',
    where: 'Greystones, Co. Wicklow',
    free: 'Available from 1 December',
    url: `${APP}/homes/1a1b2c3d4e5f`,
    photo: null,
  },
];

const alert = (count: 1 | 2, more = 0, searches = [SEARCH]) =>
  searchAlertEmail({
    homes: homes.slice(0, count),
    more,
    searches,
    searchUrl: `${APP}/?where=greystones&beds=2&max=2000`,
    manageUrl: `${APP}/saved`,
    unsubscribeUrl: `${APP}/alerts/${TOKEN}/stop`,
  });

/**
 * UX-SR-10, Q83: the words of the alert, pinned. NEW WORDING for the solicitor. If a test here
 * fails, the wording has changed: agree it before updating.
 */
describe('UX-SR-10, UX-SR-47, Q83: the saved-search alert says exactly this', () => {
  it('UX-SR-10: a saved search in words is its chips, as search shows them', () => {
    // The place's name comes from Gaff's place index, looked up on the server.
    expect(
      searchWords(
        { where: ['greystones'], beds: 2, maxRent: 2000, pets: true },
        NOW,
        'Greystones, Co. Wicklow',
      ),
    ).toBe('Greystones, Co. Wicklow · Up to €2,000 a month · 2+ bedrooms · Pets considered');
  });

  it('UX-SR-29 to UX-SR-32, Q75: several places, and what is asked from and to', () => {
    expect(
      searchWords(
        {
          where: ['rathgar', 'donnybrook'],
          minRent: 1800,
          maxRent: 2400,
          beds: 2,
          baths: 1,
          moveFrom: '2027-01-15',
          moveTo: '2027-01-30',
          minLease: 6,
          maxLease: 12,
          furnishing: ['furnished', 'part_furnished'],
          type: ['apartment', 'studio'],
        },
        NOW,
        'Rathgar and Donnybrook',
      ),
    ).toBe(
      'Rathgar and Donnybrook · €1,800 to €2,400 a month · 2+ bedrooms · 1+ bathrooms · Apartment or studio · Furnished or part furnished · Move in 15 to 30 January 2027 · Lease 6 months to 1 year',
    );
  });

  it('Q75: one place with its distance, and the features each by name', () => {
    expect(
      searchWords(
        { where: ['rathgar'], within: 2, pets: true, parking: true, maxLease: 24 },
        NOW,
        'Rathgar, Dublin 6',
      ),
    ).toBe('Rathgar, Dublin 6 · Within 2 km · Lease up to 2 years · Pets considered · Parking');
  });

  it('UX-SR-47: the alert, for one home', () => {
    const email = alert(1);
    expect(email.subject).toBe('New: 2-bed apartment in Greystones, €1,900 a month');
    expect(email.button).toBe('See this search');
    expect(email.text).toBe(
      [
        'Hello,',
        '',
        'A new home fits your search: Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month.',
        '',
        '€1,900 a month · 2 bed · 1 bath · Apartment · Greystones, Co. Wicklow · Available now',
        `${APP}/homes/0a1b2c3d4e5f`,
        '',
        `${APP}/?where=greystones&beds=2&max=2000`,
        '',
        'We’ll email you when another home fits.',
        '',
        `Manage alerts: ${APP}/saved`,
        '',
        `Unsubscribe: ${APP}/alerts/${TOKEN}/stop`,
        '',
        'Gaff',
      ].join('\n'),
    );
  });

  it('UX-SR-10: the alert, for several homes and several searches', () => {
    const email = alert(2, 0, ['Greystones, Co. Wicklow', 'Bray, Co. Wicklow']);
    expect(email.subject).toBe('2 new homes fit your search');
    expect(email.lead).toBe('2 new homes fit your saved searches.');
    expect(email.button).toBe('See all homes');
  });

  it('UX-SR-48: a long list is one email: it says how many more, and the button shows them all', () => {
    const email = alert(2, 22);
    expect(email.subject).toBe('24 new homes fit your search');
    expect(email.button).toBe('See all 24 homes');
    expect(email.text).toContain(
      `And 22 more. See all 24 homes:\n${APP}/?where=greystones&beds=2&max=2000`,
    );
  });

  it('UX-SR-47, Q83: every alert has one button, a card for each home, "Manage alerts" and "Unsubscribe"', () => {
    for (const count of [1, 2] as const) {
      const email = alert(count);
      const { html, text } = layOutAlertEmail({ ...email, appUrl: APP });
      expect(text).toBe(email.text);
      expect(html.match(/data-email="button"/g)).toHaveLength(1);
      expect(html.match(/data-email="home"/g)).toHaveLength(count);
      expect(html).toContain(`<a href="${APP}/saved"`);
      expect(html).toContain('>Manage alerts</a>');
      expect(html).toContain('>Unsubscribe</a>');
      // A photo is a link to the home, named by the home: never a picture alone.
      expect(html).toContain(
        `<a href="${APP}/homes/0a1b2c3d4e5f"><img src="${APP}/media/homes/a/b/preview.jpg" width="560" alt="2 bed · 1 bath · Apartment, Greystones, Co. Wicklow"`,
      );
      // Q86: each card says what a card in search says, and all of it is in the plain text too.
      for (const home of homes.slice(0, count)) {
        for (const said of [home.facts, home.where, home.free]) {
          expect(html).toContain(said);
          expect(text).toContain(said);
        }
        // The rent's figure is weighed over "a month", so the two are apart in the HTML.
        const [figure] = home.rent.split(' ');
        expect(html).toContain(`${figure}<span`);
        expect(html).toContain(' a month</span>');
        expect(text).toContain(home.rent);
        // Nothing on a card names who lists the home, or the home's own address.
        expect(html).not.toMatch(/Harbour Road|Burnaby Park|landlord/i);
      }
      // Q83: nothing about what a rent was.
      expect(html).not.toMatch(/rent down|down from/i);
    }
  });

  it('rule 3: nothing in these words is about a protected ground, or recommends anyone', () => {
    const words = JSON.stringify([savedCopy, alert(2)]);
    expect(findProtectedGrounds(words)).toEqual([]);
    for (const word of ['suits', 'ideal for', 'perfect for', 'hurry', '!']) {
      expect(words.toLowerCase()).not.toContain(word);
    }
  });

  it('Q83: how often is one word each', () => {
    expect(savedCopy.howOften).toEqual({
      instant: 'Instantly',
      daily: 'Daily',
      weekly: 'Weekly',
      off: 'Never',
    });
  });
});
