import { expect, it, vi, afterEach } from 'vitest';
import { capture, continuation, decodeCapture } from './capture';

afterEach(() => {
  vi.unstubAllGlobals();
});
it('searches Ireland using a provider token and follows a signed result', async () => {
  const link = 'https://api.autoaddress.com/3.0/lookup?sig=example';
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ token: 'sample-token' }))
    .mockResolvedValueOnce(Response.json({ options: [{ link: { title: 'Example', href: link } }] }))
    .mockResolvedValueOnce(
      Response.json({
        address: {
          lines: [{ value: 'Apartment 1' }, { value: 'Example Court' }],
          city: { value: '' },
          region: { value: 'Dublin 9' },
          postcode: { value: 'D09 AB12' },
          country: { iso: 'IE' },
        },
      }),
    );
  vi.stubGlobal('fetch', request);
  const query = 'Example';
  expect(await capture('key', { query })).toEqual({
    token: 'sample-token',
    choices: [{ title: 'Example', link }],
  });
  expect(request.mock.calls[1]![0].searchParams.get('country')).toBe('IE');
  expect(request.mock.calls[1]![1].headers.Authorization).toBe('Bearer sample-token');
  expect(await capture('key', { query, link })).toEqual({
    address: {
      addressLine1: 'Apartment 1',
      addressLine2: 'Example Court',
      area: 'Dublin 9',
      county: 'Dublin',
      eircode: 'D09 AB12',
    },
  });
});
it('rejects invalid results and unknown destinations', () => {
  expect(() => decodeCapture({ error: true })).toThrow();
  expect(() => continuation('https://example.com/3.0/lookup?sig=sample')).toThrow();
  expect(() => continuation('/3.0/lookup')).toThrow();
});
