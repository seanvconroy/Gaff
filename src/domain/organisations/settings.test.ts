import { describe, expect, it } from 'vitest';
import { settingsRowHref, settingsRows } from './settings';

describe('UX-ST-1: Settings is a list of rows, each its own page', () => {
  it('UX-ST-1: an agency admin sees the agency’s rows; where tenants pay once it’s set', () => {
    expect(settingsRows({ kind: 'agency', role: 'admin', paymentAccountSet: false })).toEqual([
      'enquiries',
      'assistant',
      'income',
      'agency',
      'team',
    ]);
    expect(settingsRows({ kind: 'agency', role: 'admin', paymentAccountSet: true })).toEqual([
      'enquiries',
      'assistant',
      'income',
      'payment',
      'agency',
      'team',
    ]);
  });

  it('UX-ST-1, UX-AG-10: a private landlord has no agency row and no team', () => {
    expect(
      settingsRows({ kind: 'private_landlord', role: 'admin', paymentAccountSet: true }),
    ).toEqual(['enquiries', 'assistant', 'income', 'payment']);
  });

  it('UX-ST-1, UX-AG-8: an agent who isn’t an admin changes none of them, and sees the team', () => {
    expect(settingsRows({ kind: 'agency', role: 'negotiator', paymentAccountSet: true })).toEqual([
      'team',
    ]);
  });

  it('UX-ST-3, UX-AI-14: no usual times, and one row for the assistant', () => {
    const all = settingsRows({ kind: 'agency', role: 'admin', paymentAccountSet: true });
    expect(all.filter((row) => row === 'assistant')).toHaveLength(1);
    expect(Object.keys(settingsRowHref)).not.toContain('usual');
    for (const row of all) expect(settingsRowHref[row]).toBe(`/settings/${row}`);
  });

  it('an admin on the new letting side has a row for the lease their homes use', () => {
    const rows = (role: 'admin' | 'negotiator', newLetting: boolean) =>
      settingsRows({ kind: 'agency', role, paymentAccountSet: true, newLetting });
    expect(rows('admin', true)).toContain('lease');
    expect(rows('admin', false)).not.toContain('lease');
    expect(rows('negotiator', true)).not.toContain('lease');
  });
});
