import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTokens, type Theme } from './lib';

/**
 * M129, M130 (docs/deploy.md, "The search map"): the style Google's map is given is kept as two
 * files to import in Google's console, one for each theme. Google holds its own copy, so a
 * token that changes is changed there by importing the file again; this test holds the files to
 * the tokens, so the files can't fall behind.
 */

interface MapStyle {
  variant: Theme;
  styles: Array<{
    id: string;
    geometry?: { fillColor?: string };
    label?: { textFillColor?: string; textStrokeColor?: string; visible?: boolean };
  }>;
}

const tokens = loadTokens();
const read = (theme: Theme): MapStyle =>
  JSON.parse(readFileSync(join('docs', 'map-style', `gaff-${theme}.json`), 'utf8')) as MapStyle;

describe.each(['light', 'dark'] as const)('M129, M130: the %s map style', (theme) => {
  const style = read(theme);
  const rule = (id: string) => style.styles.find((each) => each.id === id);
  const colour = (name: string) => tokens.colors[name]![theme];

  it('is for its own theme', () => {
    expect(style.variant).toBe(theme);
  });

  it('draws land, water and roads in Gaff’s tokens', () => {
    expect(rule('natural.land')?.geometry?.fillColor).toBe(colour('surface-2'));
    expect(rule('natural.water')?.geometry?.fillColor).toBe(colour('info-bg'));
    expect(rule('infrastructure.roadNetwork')?.geometry?.fillColor).toBe(colour('border'));
  });

  it('writes every label in muted ink, outlined in the page’s white', () => {
    for (const id of ['natural', 'political', 'infrastructure']) {
      expect(rule(id)?.label).toEqual({
        textFillColor: colour('ink-muted'),
        textStrokeColor: colour('surface-0'),
      });
    }
  });

  it('shows no business or other point of interest: only Gaff’s homes are on the map', () => {
    expect(rule('pointOfInterest')?.label).toEqual({ visible: false });
  });
});
