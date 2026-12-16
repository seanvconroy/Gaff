import { describe, expect, it } from 'vitest';
import { findProtectedGrounds } from '@/domain/compliance/protected-grounds';
import { emailBlocks } from '@/domain/messages/email';
import { layOutAlertEmail } from './email-layout';
import { confirmSearchEmail, savedCopy, searchAlertEmail, searchWords } from './saved';

const APP = 'https://gaff.ie';
const NOW = new Date('2026-11-17T12:00:00Z');
const TOKEN = 'a'.repeat(43);

const homes = [
  {
    address: '4 Harbour Road, Greystones, Co. Wicklow',
    kind: '2-bed apartment',
    area: 'Greystones',
    rent: '€1,900 a month',
    free: 'Free now',
    rentWas: null,
    url: `${APP}/homes/0a1b2c3d4e5f`,
    photo: `${APP}/media/homes/a/b/preview.jpg`,
  },
  {
    address: '9 Burnaby Park, Greystones, Co. Wicklow',
    kind: '3-bed house',
    area: 'Greystones',
    rent: '€1,950 a month',
    free: 'Free from Tuesday 1 December',
    rentWas: '€2,100 a month',
    url: `${APP}/homes/1a1b2c3d4e5f`,
    photo: null,
  },
];

const alert = (count: 1 | 2, frequency: 'instant' | 'daily' | 'weekly' = 'instant', more = 0) =>
  searchAlertEmail({
    homes: homes.slice(0, count),
    more,
    searches: ['Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month'],
    searchUrl: `${APP}/?where=greystones&beds=2&max=2000`,
    stopUrl: `${APP}/alerts/${TOKEN}/stop`,
    frequency,
    oftenUrl: `${APP}/alerts/${TOKEN}/often`,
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
        { where: 'greystones', beds: 2, maxRent: 2000, pets: false },
        NOW,
        'Greystones, Co. Wicklow',
      ),
    ).toBe('Greystones, Co. Wicklow · 2+ bedrooms · Up to €2,000 a month · No pets');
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

  it('UX-SR-32: the email that confirms the address says how often they chose', () => {
    const text = (frequency: 'daily' | 'weekly') =>
      confirmSearchEmail({ search: 'Greystones', confirmUrl: APP, frequency }).text;
    expect(text('daily')).toContain(
      'Once you confirm, we’ll email you once a day, at 8am, when a new home fits.',
    );
    expect(text('weekly')).toContain(
      'Once you confirm, we’ll email you once a week, at 8am on a Monday, when a new home fits.',
    );
  });

  it('UX-SR-10, UX-SR-33: the alert, for one home', () => {
    const email = alert(1);
    expect(email.subject).toBe('New: 2-bed apartment in Greystones, €1,900 a month');
    expect(email.button).toBe('See homes that fit');
    expect(email.text).toBe(
      [
        'Hello,',
        '',
        'A new home on Gaff fits what you asked for: Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month.',
        '',
        '€1,900 a month · 2-bed apartment · 4 Harbour Road, Greystones, Co. Wicklow · Free now',
        `${APP}/homes/0a1b2c3d4e5f`,
        '',
        `${APP}/?where=greystones&beds=2&max=2000`,
        '',
        'You can ask to view it on its page, and you’ll hear back either way. We’ll email you again as soon as another home fits.',
        '',
        `Change how often: ${APP}/alerts/${TOKEN}/often`,
        '',
        `Stop these: ${APP}/alerts/${TOKEN}/stop`,
        '',
        'Gaff',
      ].join('\n'),
    );
  });

  it('M86, UX-SR-32: a daily or weekly alert says when the next one comes', () => {
    expect(alert(1, 'daily').next).toBe(
      'You can ask to view it on its page, and you’ll hear back either way. We’ll email you again at 8am on a day another home fits.',
    );
    expect(alert(1, 'weekly').next).toBe(
      'You can ask to view it on its page, and you’ll hear back either way. We’ll email you again at 8am on a Monday, when another home fits.',
    );
  });

  it('UX-SR-33: a home whose rent came down says so, and what it was', () => {
    const email = searchAlertEmail({
      homes: [homes[1]!],
      searches: ['Greystones, Co. Wicklow'],
      searchUrl: `${APP}/?where=greystones`,
      stopUrl: `${APP}/alerts/${TOKEN}/stop`,
      frequency: 'instant',
      oftenUrl: `${APP}/alerts/${TOKEN}/often`,
    });
    expect(email.subject).toBe('Rent down: 3-bed house in Greystones, now €1,950 a month');
    expect(email.lead).toBe(
      'The rent has come down on a home that fits what you asked for: Greystones, Co. Wicklow.',
    );
    expect(email.text).toContain(
      '€1,950 a month, down from €2,100 a month · 3-bed house · 9 Burnaby Park, Greystones, Co. Wicklow · Free from Tuesday 1 December',
    );
  });

  it('UX-SR-10: the alert, for several homes and several searches', () => {
    const email = searchAlertEmail({
      homes: [homes[0]!, { ...homes[1]!, rentWas: null }],
      searches: ['Greystones, Co. Wicklow', 'Bray, Co. Wicklow'],
      searchUrl: `${APP}/?where=greystones`,
      stopUrl: `${APP}/alerts/${TOKEN}/stop`,
      frequency: 'instant',
      oftenUrl: `${APP}/alerts/${TOKEN}/often`,
    });
    expect(email.subject).toBe('2 new homes fit your search');
    expect(email.lead).toBe('2 new homes on Gaff fit what you asked for in your searches.');
    expect(email.next).toContain(
      'You can ask to view any of them on its page, and you’ll hear back either way.',
    );
    // Where one of them is news because its rent came down, it isn't called new.
    expect(alert(2).subject).toBe('2 homes fit your search');
    expect(alert(2).lead).toContain('2 homes on Gaff are new or lower in rent, and fit');
  });

  it('UX-SR-34: a long list is one email: it says how many more, and the button shows them all', () => {
    const email = alert(2, 'instant', 22);
    expect(email.subject).toBe('24 homes fit your search');
    expect(email.button).toBe('See all 24 homes');
    expect(email.text).toContain(
      `And 22 more. See all 24 homes:\n${APP}/?where=greystones&beds=2&max=2000`,
    );
  });

  it('UX-SR-10, UX-SR-33: every alert has one button, a card for each home, and "Stop these"', () => {
    for (const count of [1, 2] as const) {
      const email = alert(count);
      expect(emailBlocks(email.text)).toContainEqual({
        type: 'named-link',
        label: 'Stop these',
        url: `${APP}/alerts/${TOKEN}/stop`,
      });
      const { html, text } = layOutAlertEmail({ ...email, appUrl: APP });
      expect(text).toBe(email.text);
      expect(html.match(/data-email="button"/g)).toHaveLength(1);
      expect(html.match(/data-email="home"/g)).toHaveLength(count);
      expect(html).toContain('>Stop these</a>');
      expect(html).toContain('>Change how often</a>');
      // A photo is a link to the home, named by the home: never a picture alone.
      expect(html).toContain(
        `<a href="${APP}/homes/0a1b2c3d4e5f"><img src="${APP}/media/homes/a/b/preview.jpg" width="560" alt="2-bed apartment, 4 Harbour Road, Greystones, Co. Wicklow"`,
      );
      // Everything the cards say is in the plain text too.
      for (const home of homes.slice(0, count)) {
        for (const said of [home.rent, home.kind, home.address, home.free]) {
          expect(html).toContain(said);
          expect(text).toContain(said);
        }
      }
    }
    const lowered = layOutAlertEmail({ ...alert(2), appUrl: APP }).html;
    expect(lowered.match(/data-email="rent-down"/g)).toHaveLength(1);
    expect(lowered).toContain('Rent down from €2,100 a month');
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
