import { describe, expect, it } from 'vitest';
import { findProtectedGrounds } from '@/domain/compliance/protected-grounds';
import { emailBlocks } from '@/domain/messages/email';
import { layOutGaffEmail } from './email-layout';
import { confirmSearchEmail, savedCopy, searchAlertEmail, searchWords } from './saved';

const APP = 'https://gaff.ie';
const NOW = new Date('2026-11-17T12:00:00Z');
const TOKEN = 'a'.repeat(43);

const homes = [
  {
    address: '4 Harbour Road, Greystones, Co. Wicklow',
    rent: '€1,900 a month',
    url: `${APP}/homes/0a1b2c3d4e5f`,
  },
  {
    address: '9 Burnaby Park, Greystones, Co. Wicklow',
    rent: '€1,950 a month',
    url: `${APP}/homes/1a1b2c3d4e5f`,
  },
];

const alert = (count: 1 | 2, frequency: 'instant' | 'daily' = 'instant') =>
  searchAlertEmail({
    homes: homes.slice(0, count),
    searches: ['Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month'],
    searchUrl: `${APP}/?where=greystones&beds=2&max=2000`,
    stopUrl: `${APP}/alerts/${TOKEN}/stop`,
    frequency,
    switchUrl: `${APP}/alerts/${TOKEN}/${frequency === 'instant' ? 'daily' : 'instant'}`,
  });

/**
 * UX-SR-10: the words of the two new emails, pinned. NEW WORDING: listed for the solicitor in
 * WP-23's report. If a test here fails, the wording has changed: agree it before updating.
 */
describe('UX-SR-10, M86: the saved-search emails say exactly this', () => {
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
      'Rathgar and Donnybrook · €1,800 to €2,400 a month · 2+ bedrooms · 1+ bathrooms · Move in 15 to 30 January 2027 · Apartment or studio · Furnished or part furnished · Lease 6 months to 1 year',
    );
  });

  it('Q75: one place with its distance, and the features each by name', () => {
    expect(
      searchWords(
        { where: ['rathgar'], within: 2, pets: true, parking: true, maxLease: 24 },
        NOW,
        'Rathgar, Dublin 6',
      ),
    ).toBe('Rathgar, Dublin 6 · Within 2 km · Pets considered · Parking · Lease up to 2 years');
  });

  it('UX-SR-10: the one email that confirms the address', () => {
    const email = confirmSearchEmail({
      search: 'Greystones, Co. Wicklow · 2 bedrooms',
      confirmUrl: `${APP}/alerts/${TOKEN}`,
    });
    expect(email).toEqual({
      subject: 'Confirm your search on Gaff',
      button: 'Confirm my search',
      text: [
        'Hello,',
        '',
        'You asked Gaff to tell you when a home comes up: Greystones, Co. Wicklow · 2 bedrooms.',
        '',
        `${APP}/alerts/${TOKEN}`,
        '',
        'Once you confirm, we’ll email you as soon as a new home fits. If you didn’t ask for this, there’s nothing to do: the search is dropped tomorrow.',
        '',
        'Gaff',
      ].join('\n'),
    });
  });

  it('UX-SR-10: the alert, for one home', () => {
    expect(alert(1)).toEqual({
      subject: 'A new home fits your search: 4 Harbour Road, Greystones, Co. Wicklow',
      button: 'See homes that fit',
      text: [
        'Hello,',
        '',
        'A new home on Gaff fits what you asked for: Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month.',
        '',
        `4 Harbour Road, Greystones, Co. Wicklow, €1,900 a month: ${APP}/homes/0a1b2c3d4e5f`,
        '',
        `${APP}/?where=greystones&beds=2&max=2000`,
        '',
        'You can ask to view it on its page, and you’ll hear back either way. We’ll email you again as soon as another home fits.',
        '',
        `Once a day instead: ${APP}/alerts/${TOKEN}/daily`,
        '',
        `Stop these: ${APP}/alerts/${TOKEN}/stop`,
        '',
        'Gaff',
      ].join('\n'),
    });
  });

  it('M86: the daily alert says when the next one comes, and offers as soon as one is listed', () => {
    const email = alert(1, 'daily');
    expect(email.text).toContain(
      'You can ask to view it on its page, and you’ll hear back either way. We’ll email you again at 8am on a day another home fits.',
    );
    expect(email.text).toContain(
      `As soon as one is listed instead: ${APP}/alerts/${TOKEN}/instant`,
    );
  });

  it('UX-SR-10: the alert, for several homes and several searches', () => {
    const email = searchAlertEmail({
      homes,
      searches: ['Greystones, Co. Wicklow', 'Bray, Co. Wicklow'],
      searchUrl: `${APP}/?where=greystones`,
      stopUrl: `${APP}/alerts/${TOKEN}/stop`,
      frequency: 'instant',
      switchUrl: `${APP}/alerts/${TOKEN}/daily`,
    });
    expect(email.subject).toBe('2 new homes fit your search');
    expect(email.text).toContain('2 new homes on Gaff fit what you asked for in your searches.');
    expect(email.text).toContain(
      'You can ask to view any of them on its page, and you’ll hear back either way.',
    );
  });

  it('UX-SR-10: every alert has "Stop these", which is a link, and one button', () => {
    for (const count of [1, 2] as const) {
      const email = alert(count);
      const blocks = emailBlocks(email.text);
      expect(blocks).toContainEqual({
        type: 'named-link',
        label: 'Stop these',
        url: `${APP}/alerts/${TOKEN}/stop`,
      });
      // Each home is a link named by its address and rent.
      // M86: and the switch to once a day is a named link too.
      expect(blocks.filter((block) => block.type === 'named-link')).toHaveLength(count + 2);
      const { html } = layOutGaffEmail({
        subject: email.subject,
        body: email.text,
        button: email.button,
        appUrl: APP,
      });
      expect(html.match(/data-email="button"/g)).toHaveLength(1);
      expect(html).toContain('>Stop these</a>');
    }
  });

  it('rule 3: nothing in these words is about a protected ground, or recommends anyone', () => {
    const words = JSON.stringify([
      savedCopy,
      alert(2),
      confirmSearchEmail({ search: '', confirmUrl: APP }),
    ]);
    expect(findProtectedGrounds(words)).toEqual([]);
    for (const word of ['suits', 'ideal for', 'perfect for', 'hurry', '!']) {
      expect(words.toLowerCase()).not.toContain(word);
    }
  });
});
