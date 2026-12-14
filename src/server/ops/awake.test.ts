import { describe, expect, it } from 'vitest';
import { isLikelyBot } from '@/domain/map/robots';
import { AWAKE_USER_AGENT, awakePaths, keepAwake } from './awake';

describe('Q68: the minute tick keeps the public pages’ servers awake', () => {
  it('asks its own first screen and the smallest route, and reads each answer to its end', async () => {
    const asked: Array<{ url: string; agent: string | null; read: boolean }> = [];
    const ask = (async (url: URL | RequestInfo, init?: RequestInit) => {
      const entry = {
        url: String(url),
        agent: new Headers(init?.headers).get('user-agent'),
        read: false,
      };
      asked.push(entry);
      return {
        status: entry.url.endsWith('/api/awake') ? 204 : 200,
        arrayBuffer: async () => {
          entry.read = true;
          return new ArrayBuffer(0);
        },
      } as Response;
    }) as typeof fetch;
    const answers = await keepAwake('https://gaff.example', ask);
    expect(asked.map((each) => each.url)).toEqual([
      'https://gaff.example/',
      'https://gaff.example/api/awake',
    ]);
    expect(asked.every((each) => each.read)).toBe(true);
    expect(answers).toEqual([
      { path: '/', status: 200 },
      { path: '/api/awake', status: 204 },
    ]);
    expect(awakePaths).toEqual(['/', '/api/awake']);
  });

  it('says what it is, and is answered as a robot is: the list alone, and nothing counted', () => {
    expect(AWAKE_USER_AGENT).toContain('Gaff');
    expect(isLikelyBot(AWAKE_USER_AGENT)).toBe(true);
  });

  it('makes nothing of a failure: the next tick asks again', async () => {
    const ask = (async (url: URL | RequestInfo) => {
      if (String(url).endsWith('/')) throw new Error('no answer');
      return { status: 204, arrayBuffer: async () => new ArrayBuffer(0) } as Response;
    }) as typeof fetch;
    expect(await keepAwake('https://gaff.example', ask)).toEqual([
      { path: '/', status: null },
      { path: '/api/awake', status: 204 },
    ]);
  });
});
