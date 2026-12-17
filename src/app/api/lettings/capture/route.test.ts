import { afterEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const user = vi.hoisted(() =>
  vi.fn(async (): Promise<{ id: string } | null> => ({ id: 'landlord' })),
);
vi.mock('@/server/auth/member', () => ({ currentUser: user }));
const settings = vi.hoisted(() => ({
  GAFF_ENV: 'test',
  ADDRESS_SEARCH: 'sample',
  GEODIRECTORY_API_TOKEN: 'test-only-token' as string | undefined,
  GEODIRECTORY_AUTOCOMPLETE_TOKEN: undefined as string | undefined,
  AUTH_SECRET: 'test-only-signing-key',
}));
vi.mock('@/lib/env', () => ({ env: () => settings }));

function previewOnly() {
  settings.GEODIRECTORY_API_TOKEN = undefined;
  settings.GEODIRECTORY_AUTOCOMPLETE_TOKEN = 'preview-only-token';
}

afterEach(() => {
  settings.GAFF_ENV = 'test';
  settings.GEODIRECTORY_API_TOKEN = 'test-only-token';
  settings.GEODIRECTORY_AUTOCOMPLETE_TOKEN = undefined;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const example = {
  identification: '1704071036675512',
  addr_1: 'Apartment 1',
  addr_2: 'Example Court',
  addr_3: 'Dublin 1',
  addr_4: 'CO. DUBLIN',
  eircode: 'D01F5P2',
};
const full = { ...example, county: 'Co. DUBLIN', post_town: 'Dublin 1', locality: '' };
function submit(query: string, link = '') {
  return POST(
    new Request('https://gaff.example/api/lettings/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, link }),
    }),
  );
}
function provider() {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ results: [example] }));
  vi.stubGlobal('fetch', request);
  return request;
}
async function pick(query = 'd01f5p2') {
  const response = await submit(query);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  const data = await response.json();
  expect(data).toEqual({
    choices: [
      {
        title: 'Apartment 1, Example Court, Dublin 1, Co. Dublin, D01 F5P2',
        link: expect.any(String),
      },
    ],
  });
  expect(JSON.stringify(data)).not.toContain('test-only');
  return data.choices[0].link as string;
}
it('searches by Eircode and only retrieves a full address on selection', async () => {
  const request = provider().mockResolvedValueOnce(Response.json({ results: [full] }));
  const link = await pick();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    'https://www.geoaddress-checked.ie/api/v3/search-address',
    expect.objectContaining({
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: { Authorization: 'Bearer test-only-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: 'D01 F5P2' }),
    }),
  );
  const result = await submit('d01f5p2', link);
  expect(request).toHaveBeenLastCalledWith(
    'https://www.geoaddress-checked.ie/api/v3/search-identification',
    expect.objectContaining({ body: JSON.stringify({ identification: example.identification }) }),
  );
  expect(await result.json()).toEqual({
    address: {
      addressLine1: 'Apartment 1',
      addressLine2: 'Example Court',
      area: 'Dublin 1',
      county: 'Dublin',
      eircode: 'D01 F5P2',
    },
  });
});
it('returns no suggestions for an empty search result', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ results: [] })));
  expect(await (await submit('Unknown town')).json()).toEqual({ choices: [] });
});
it('keeps credit failures distinct from empty results without leaking provider details or substituting fixtures', async () => {
  provider().mockResolvedValueOnce(
    Response.json({ code: 401007, message: 'No user credit remaining' }, { status: 401 }),
  );
  const query = '12 Ranelagh Road';
  const result = await submit(query, await pick(query));
  expect(result.status).toBe(503);
  expect(await result.text()).toBe('');
});
it('rejects anonymous, forged, cross-user and expired selections before billing', async () => {
  vi.useFakeTimers();
  const request = provider();
  const query = 'Example Court';
  user.mockResolvedValueOnce(null);
  expect((await submit(query)).status).toBe(401);
  const link = await pick(query);
  expect((await submit(query, 'https://example.com/lookup')).status).toBe(400);
  expect((await submit(query, link.replace(example.identification, '123'))).status).toBe(400);
  expect((await submit('Different query', link)).status).toBe(400);
  user.mockResolvedValueOnce({ id: 'another' });
  expect((await submit(query, link)).status).toBe(400);
  vi.advanceTimersByTime(600001);
  expect((await submit(query, link)).status).toBe(400);
  expect(request).toHaveBeenCalledTimes(1);
});
it.each([
  { county: 'Unknown' },
  { identification: '321' },
  { eircode: '' },
  { locality: null, post_town: '' },
])('rejects incomplete or inconsistent details %o', async (patch) => {
  provider().mockResolvedValueOnce(Response.json({ results: [{ ...full, ...patch }] }));
  expect((await submit('d01f5p2', await pick())).status).toBe(502);
});

it('returns editable address fields, with no samples or paid detail requests', async () => {
  const request = provider();
  const link = await pick();
  previewOnly();
  request.mockResolvedValueOnce(Response.json({ results: [example] }));
  const result = await submit('d01f5p2');
  const data = await result.json();
  expect(data).toEqual({
    choices: [
      {
        title: 'Apartment 1, Example Court, Dublin 1, Co. Dublin, D01 F5P2',
        prefill: {
          addressLine1: 'Apartment 1',
          addressLine2: 'Example Court',
          area: 'Dublin 1',
          county: 'Dublin',
          eircode: 'D01 F5P2',
        },
      },
    ],
  });
  expect(data.address).toBeUndefined();
  expect(JSON.stringify(data)).not.toContain('preview-only-token');
  expect((await submit('d01f5p2', link)).status).toBe(400);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith(
    'https://www.geoaddress-checked.ie/api/v3/search-address',
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer preview-only-token' }),
    }),
  );
});
it('returns an outage without samples if live autocomplete fails', async () => {
  previewOnly();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));
  const response = await submit('Ranelagh');
  expect(response.status).toBe(503);
  expect(await response.text()).toBe('');
});

it('formats a Dublin suggestion with a separate building number', async () => {
  previewOnly();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(
      Response.json({
        results: [
          {
            identification: '123',
            addr_1: '13',
            addr_2: 'OAKLANDS DRIVE',
            addr_3: 'DUBLIN 6',
            eircode: 'D06EN29',
          },
        ],
      }),
    ),
  );
  const response = await submit('d06en29');
  expect(await response.json()).toEqual({
    choices: [
      {
        title: '13 Oaklands Drive, Dublin 6, D06 EN29',
        prefill: {
          addressLine1: '13 Oaklands Drive',
          area: 'Dublin 6',
          county: 'Dublin',
          eircode: 'D06 EN29',
        },
      },
    ],
  });
});

it('never returns fictional records on staging when the provider is missing', async () => {
  settings.GAFF_ENV = 'staging';
  settings.GEODIRECTORY_API_TOKEN = undefined;
  const response = await submit('Ranelagh');
  expect(response.status).toBe(503);
  expect(await response.text()).toBe('');
});
