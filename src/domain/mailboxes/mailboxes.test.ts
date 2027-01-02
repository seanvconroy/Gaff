import { describe, expect, it } from 'vitest';
import { bareAddress, lookFrom, mayOpen, provenSender } from './mailboxes';

describe('What Gaff opens in a connected inbox', () => {
  it('opens the portals’ email and the agency’s own website’s, and nothing else', () => {
    expect(mayOpen('Daft.ie <noreply@daft.ie>', null)).toBe(true);
    expect(mayOpen('noreply@mail.daft.ie', null)).toBe(true);
    expect(mayOpen('"MyHome.ie" <enquiries@myhome.ie>', null)).toBe(true);
    expect(mayOpen('Web <web@larkfield.example.ie>', 'web@larkfield.example.ie')).toBe(true);
    for (const from of [
      'Mam <mam@example.ie>',
      'web@larkfield.example.ie',
      'noreply@notdaft.ie',
      'noreply@daft.ie.example.com',
      'daft.ie <someone@example.com>',
      '"noreply@daft.ie" <someone@example.com>',
      'noreply@daft.ie <someone@example.com>, x',
      '',
    ]) {
      expect(mayOpen(from, null), from).toBe(false);
    }
  });

  it('reads one address, or none', () => {
    expect(bareAddress('Daft.ie <NoReply@Daft.ie>')).toBe('noreply@daft.ie');
    expect(bareAddress('a@b.ie, c@d.ie')).toBeNull();
  });
});

describe('Whether an email really came from who it says', () => {
  const from = 'Daft.ie <noreply@daft.ie>';
  const proven = (value: string, sender = from) =>
    provenSender([['Authentication-Results', value]], sender);

  it('believes Microsoft’s and Google’s own findings', () => {
    expect(
      proven(
        'spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=bounce.example.net; dkim=pass (signature was verified)\n header.d=daft.ie;dmarc=pass action=none header.from=daft.ie;compauth=pass reason=100',
      ),
    ).toBe(true);
    expect(
      proven('mx.google.com; dkim=pass header.i=@daft.ie header.s=s1 header.b=abc; spf=none'),
    ).toBe(true);
    expect(
      proven(
        'mx.google.com; spf=pass (google.com: designates) smtp.mailfrom=web@larkfield.example.ie',
        'web@larkfield.example.ie',
      ),
    ).toBe(true);
  });

  it('doesn’t believe a pass for somebody else’s domain, a failure, or silence', () => {
    expect(proven('dkim=pass header.d=example.com; dmarc=fail header.from=daft.ie')).toBe(false);
    expect(proven('spf=pass smtp.mailfrom=someone@example.com; dkim=none')).toBe(false);
    expect(proven('spf=fail smtp.mailfrom=noreply@daft.ie; dkim=fail header.d=daft.ie')).toBe(
      false,
    );
    expect(proven('')).toBe(false);
    expect(provenSender([], from)).toBe(false);
  });

  it('reads only the header the inbox’s own service added, which is the first', () => {
    expect(
      provenSender(
        [
          ['Received', 'from somewhere'],
          ['Authentication-Results', 'dkim=none; dmarc=fail header.from=daft.ie'],
          ['Authentication-Results', 'dkim=pass header.d=daft.ie; dmarc=pass header.from=daft.ie'],
        ],
        from,
      ),
    ).toBe(false);
  });
});

it('looks a little further back each time, and never before they connected', () => {
  const at = (time: string) => new Date(`2027-01-05T${time}:00Z`);
  expect(lookFrom({ readTo: at('12:00'), connectedAt: at('09:00') })).toEqual(at('11:50'));
  expect(lookFrom({ readTo: at('09:04'), connectedAt: at('09:00') })).toEqual(at('09:00'));
});
