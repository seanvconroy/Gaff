import { describe, expect, it } from 'vitest';
import { plainPdf } from '@/lib/pdf';
import { leaseBlankNames, leaseBlanks, leaseDocument, type LeaseFacts, leaseHtml } from './lease';

const facts: LeaseFacts = {
  address: '12 Mill Lane, Dublin 8',
  landlords: [
    { name: 'Declan Roche', address: '4 Sea Road, Galway' },
    { name: 'Niamh Roche', address: '4 Sea Road, Galway' },
  ],
  agent: { name: 'Harbour Lettings', licence: '001234', phone: '+35312345678' },
  tenants: ['Ana Silva', 'Luís Costa'],
  terms: {
    rentCents: 215_000,
    depositCents: 215_000,
    startDate: '2027-02-01',
    months: 12,
    bookingCents: 0,
  },
};

describe('The lease, from what Gaff knows', () => {
  const words = JSON.stringify(leaseDocument(facts));

  it('names everyone, the home, the money and the days', () => {
    for (const each of [
      'Ana Silva',
      'Luís Costa',
      'Declan Roche',
      'Niamh Roche',
      '4 Sea Road, Galway',
      '12 Mill Lane, Dublin 8',
      '€2,150',
      '1 February 2027',
      'Harbour Lettings',
    ]) {
      expect(words).toContain(each);
    }
  });

  it('is never called the RTB’s own, and asks nothing about anyone', () => {
    expect(words).not.toMatch(/RTB (standard|sample|template)|PPS|nationality|date of birth/i);
  });

  it('fills an agency’s own lease by the names its blanks were placed with', () => {
    expect(Object.keys(leaseBlanks(facts))).toEqual([...leaseBlankNames]);
    expect(Object.values(leaseBlanks(facts)).every(Boolean)).toBe(true);
  });

  it('gives each person a place to sign, and nothing typed can add to the page', () => {
    const html = leaseHtml(leaseDocument({ ...facts, tenants: ['<script>alert(1)</script>'] }), [
      { role: 'Renter 1', name: '<b>Ana</b>' },
      { role: 'Landlord 1', name: 'Declan Roche' },
    ]);
    expect(html.match(/<signature-field /g)).toHaveLength(2);
    expect(html).not.toMatch(/<script|<b>/);
  });
});

describe('The plain PDF the stand-in seals', () => {
  it('is a PDF whose index points at each part, over as many pages as it takes', () => {
    const { title, sections } = leaseDocument(facts);
    const text = plainPdf(title, [...sections, ...sections]).toString('latin1');
    expect(text.startsWith('%PDF-1.')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(Number(/\/Count (\d+)/.exec(text)![1])).toBeGreaterThan(1);
    const start = Number(/startxref\s+(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const places = [...text.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    places.forEach((at, i) =>
      expect(text.slice(at, at + 10)).toMatch(new RegExp(`^${i + 1} 0 obj`)),
    );
  });
});
