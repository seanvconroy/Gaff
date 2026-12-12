import { describe, expect, it } from 'vitest';
import { personFromGoogleClaims } from './google-prompt';

describe('UX-SI-18: who a Google credential names', () => {
  const claims = {
    sub: '110169484474386276334',
    email: 'Orla.Kelly@Example.ie',
    email_verified: true,
    hd: 'example.ie',
    name: ' Orla Kelly ',
    picture: 'https://lh3.googleusercontent.com/a/made-up',
    given_name: 'Orla',
    locale: 'en-IE',
  };

  it('reads Google’s ID for the person, their email, whether it’s checked, and their name', () => {
    expect(personFromGoogleClaims(claims)).toEqual({
      provider: 'google',
      id: '110169484474386276334',
      email: 'orla.kelly@example.ie',
      emailVerified: true,
      hostedDomain: 'example.ie',
      name: 'Orla Kelly',
    });
  });

  it('Q30: reads nothing else Google sends: no photo, no locale', () => {
    const person = personFromGoogleClaims(claims)!;
    expect(Object.keys(person).sort()).toEqual([
      'email',
      'emailVerified',
      'hostedDomain',
      'id',
      'name',
      'provider',
    ]);
  });

  it('AU4: a Gmail address has no hosted domain, and an unchecked address says so', () => {
    const gmail = personFromGoogleClaims({
      sub: '1',
      email: 'ann@gmail.com',
      email_verified: 'true',
    });
    expect(gmail).toMatchObject({ emailVerified: true, name: '' });
    expect(gmail).not.toHaveProperty('hostedDomain');
    expect(
      personFromGoogleClaims({ sub: '1', email: 'ann@gmail.com', email_verified: false }),
    ).toMatchObject({ emailVerified: false });
    expect(personFromGoogleClaims({ sub: '1', email: 'ann@gmail.com' })).toMatchObject({
      emailVerified: false,
    });
  });

  it('names nobody without Google’s ID for them or an email', () => {
    expect(personFromGoogleClaims(null)).toBeNull();
    expect(personFromGoogleClaims({ email: 'ann@gmail.com', email_verified: true })).toBeNull();
    expect(personFromGoogleClaims({ sub: '1', email_verified: true })).toBeNull();
    expect(personFromGoogleClaims({ sub: 1, email: 'ann@gmail.com' })).toBeNull();
  });
});
