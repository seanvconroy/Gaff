import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Q68 (ADR-0036): what a public page's own code brings with it. A new server loads all of it
 * before its first answer, and the person who asked waits. So the pages most people arrive on
 * never bring Claude's client libraries (large, and never called to draw a page), and bring the
 * sign-in library only for someone who is signed in. Each is loaded when it is first called
 * (`import()`), which these walks don't follow: they follow only what loads with the page.
 */

const root = process.cwd();

function fileFor(from: string, name: string): string | null {
  const base = name.startsWith('@/')
    ? join(root, 'src', name.slice(2))
    : name.startsWith('.')
      ? resolve(dirname(from), name)
      : null;
  if (!base) return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ending of ['.ts', '.tsx', '/index.ts', '/index.tsx']) {
    if (existsSync(base + ending)) return base + ending;
  }
  return null;
}

/** Every package a file's own code loads with it, by the way there from the file. */
function loadedWith(start: string): Map<string, string[]> {
  const first = join(root, start);
  const cameFrom = new Map<string, string | null>([[first, null]]);
  const packages = new Map<string, string[]>();
  const queue = [first];
  const wayTo = (file: string): string[] => {
    const way: string[] = [];
    for (let at: string | null = file; at; at = cameFrom.get(at) ?? null) {
      way.unshift(relative(root, at));
    }
    return way;
  };
  while (queue.length > 0) {
    const file = queue.shift()!;
    const text = readFileSync(file, 'utf8');
    // What loads with the file: `import` and `export … from`, but not types, and not `import()`.
    for (const [, name] of text.matchAll(
      /^(?:import|export)\s+(?!type\b)(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/gm,
    )) {
      const local = fileFor(file, name!);
      if (local) {
        if (!cameFrom.has(local)) {
          cameFrom.set(local, file);
          queue.push(local);
        }
      } else if (!name!.startsWith('.') && !name!.startsWith('@/') && !packages.has(name!)) {
        packages.set(name!, wayTo(file));
      }
    }
  }
  return packages;
}

const reaches = (packages: Map<string, string[]>, name: string) =>
  [...packages].filter(([found]) => found === name || found.startsWith(`${name}/`));

const publicPages = [
  'src/app/(search)/page.tsx',
  'src/app/(search)/to-rent/[[...place]]/page.tsx',
  'src/app/(site)/homes/[ref]/page.tsx',
  'src/app/api/search/points/route.ts',
  'src/app/api/search/card/route.ts',
];

describe('Q68: a public page’s code is only what drawing it needs', () => {
  for (const page of publicPages) {
    const packages = loadedWith(page);

    it(`${page} loads without Claude’s client libraries`, () => {
      expect(reaches(packages, '@anthropic-ai/sdk')).toEqual([]);
      expect(reaches(packages, '@anthropic-ai/bedrock-sdk')).toEqual([]);
    });

    it(`${page} loads without the sign-in library`, () => {
      expect(reaches(packages, 'better-auth')).toEqual([]);
      expect(reaches(packages, '@better-auth/passkey')).toEqual([]);
    });

    it(`${page} loads without the photo and job libraries`, () => {
      expect(reaches(packages, 'sharp')).toEqual([]);
      expect(reaches(packages, 'graphile-worker')).toEqual([]);
    });
  }

  it('the walk does follow what loads with a page: the sign-in screen brings the sign-in library', () => {
    const packages = loadedWith('src/app/(auth)/sign-in/page.tsx');
    expect(reaches(packages, 'better-auth').length).toBeGreaterThan(0);
  });

  it('Claude’s libraries are named in the adapter alone, which is loaded when a call is made', () => {
    const index = readFileSync('src/adapters/ai/index.ts', 'utf8');
    expect(index).not.toMatch(/from '\.\/(claude|clients)'/);
    expect(index).toMatch(/import\('\.\/claude'\)/);
    expect(index).toMatch(/import\('\.\/clients'\)/);
  });
});
