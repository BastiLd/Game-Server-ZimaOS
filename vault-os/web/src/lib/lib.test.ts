import { describe, expect, it } from 'vitest';
import { fileNameOf } from './download';
import { makePdf, wrap } from './pdf';
import { qrCode } from './qr';
import { checkTotp, totp } from './totp';

describe('totp', () => {
  // Test values of RFC 6238 (secret "12345678901234567890"), last six digits.
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('matches the RFC at %d s', (seconds, code) => {
    expect(totp(secret, seconds * 1000)).toBe(code);
  });
  it('accepts the step before and after, nothing else', () => {
    const now = 1_234_567_890_000;
    expect(checkTotp(secret, totp(secret, now - 30_000), now)).toBe(true);
    expect(checkTotp(secret, totp(secret, now + 30_000), now)).toBe(true);
    expect(checkTotp(secret, totp(secret, now + 90_000), now)).toBe(false);
  });
});

describe('qr', () => {
  it('is a version 5 code with its three finders', () => {
    const cells = qrCode('otpauth://totp/test?secret=ABC');
    expect(cells).toHaveLength(37);
    expect(cells.every((row) => row.length === 37)).toBe(true);
    for (const [x, y] of [
      [0, 0],
      [30, 0],
      [0, 30],
    ] as const)
      expect(cells[y]?.slice(x, x + 7)).toEqual(new Array(7).fill(true));
    expect(() => qrCode('x'.repeat(107))).toThrow(RangeError);
  });
});

describe('pdf', () => {
  it('breaks lines at spaces and keeps the indent', () => {
    expect(wrap('  eins zwei drei', 11)).toEqual(['  eins zwei', '  drei']);
    expect(wrap('abcdefgh', 3)).toEqual(['abc', 'def', 'gh']);
  });
  it('writes a file whose table of contents points at its objects', async () => {
    const blob = makePdf(
      'Prüfung',
      [
        { kind: 'title', text: 'Akte „Ä“' },
        ...Array.from({ length: 90 }, () => ({ kind: 'text' as const, text: 'Zeile → ß' })),
      ],
      (page) => `Seite ${page}`,
    );
    const text = await blob.text();
    expect(text.length).toBe(blob.size);
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    offsets.forEach((at, i) => expect(text.slice(at, at + 9)).toContain(`${i + 1} 0 obj`));
    expect(text).toContain('/Count 2');
    expect(text).toContain('Zeile -> \\337');
  });
});

it('makes safe file names', () => {
  expect(fileNameOf('Regeln & Hinweise: Teil 2')).toBe('Regeln-Hinweise-Teil-2');
  expect(fileNameOf('../..')).toBe('datei');
});
