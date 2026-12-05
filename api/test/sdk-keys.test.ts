import { describe, expect, it } from 'vitest';
import {
  extractBearer,
  generateKey,
  hashKey,
  keyPrefix,
  looksLikeKey,
  safeEqual,
  validateKeyName,
} from '../src/keys.js';

describe('step 1a: generateKey / looksLikeKey / keyPrefix', () => {
  it('makes "fs_" followed by 48 hex characters', () => {
    expect(generateKey()).toMatch(/^fs_[0-9a-f]{48}$/);
  });

  it('is deterministic when you give it the bytes', () => {
    expect(generateKey(new Uint8Array(24).fill(0xab))).toBe('fs_' + 'ab'.repeat(24));
    expect(generateKey(new Uint8Array(24))).toBe('fs_' + '00'.repeat(24));
  });

  it('makes a different key every time', () => {
    const keys = new Set(Array.from({ length: 50 }, () => generateKey()));
    expect(keys.size).toBe(50);
  });

  it('throws a RangeError unless it gets exactly 24 bytes', () => {
    expect(() => generateKey(new Uint8Array(5))).toThrow(RangeError);
    expect(() => generateKey(new Uint8Array(25))).toThrow(RangeError);
  });

  it('looksLikeKey accepts generated keys', () => {
    expect(looksLikeKey(generateKey())).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['no prefix', 'ab'.repeat(24)],
    ['wrong prefix', 'sk_' + 'ab'.repeat(24)],
    ['too short', 'fs_' + 'ab'.repeat(23)],
    ['too long', 'fs_' + 'ab'.repeat(25)],
    ['uppercase hex', 'fs_' + 'AB'.repeat(24)],
    ['not hex', 'fs_' + 'zz'.repeat(24)],
    ['trailing newline', 'fs_' + 'ab'.repeat(24) + '\n'],
    ['leading space', ' fs_' + 'ab'.repeat(24)],
  ])('looksLikeKey rejects: %s', (_name, value) => {
    expect(looksLikeKey(value)).toBe(false);
  });

  it('keyPrefix is the first 8 characters', () => {
    expect(keyPrefix('fs_' + 'ab'.repeat(24))).toBe('fs_ababa');
  });
});

describe('step 1b: hashKey', () => {
  it('is SHA-256 as hex (known test vector)', () => {
    expect(hashKey('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('is always 64 hex characters and never contains the key', () => {
    const key = generateKey();
    const hash = hashKey(key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(key);
  });

  it('is stable for the same input and different for different inputs', () => {
    expect(hashKey('x')).toBe(hashKey('x'));
    expect(hashKey('x')).not.toBe(hashKey('y'));
  });
});

describe('step 1c: safeEqual', () => {
  it('is true for equal strings', () => {
    expect(safeEqual('secret-token', 'secret-token')).toBe(true);
    expect(safeEqual('', '')).toBe(true);
  });

  it('is false for different strings', () => {
    expect(safeEqual('secret-token', 'secret-tokeN')).toBe(false);
    expect(safeEqual('a', 'b')).toBe(false);
  });

  it('is false (and does not throw) when the lengths differ', () => {
    expect(safeEqual('short', 'much longer than short')).toBe(false);
    expect(safeEqual('', 'x')).toBe(false);
  });

  it('handles non-ASCII text', () => {
    expect(safeEqual('pässwörd', 'pässwörd')).toBe(true);
    expect(safeEqual('pässwörd', 'passwörd')).toBe(false);
  });
});

describe('step 1d: extractBearer', () => {
  it('returns the token from "Bearer <token>"', () => {
    expect(extractBearer('Bearer abc123')).toBe('abc123');
  });

  it('treats the scheme as case-insensitive', () => {
    expect(extractBearer('bearer abc123')).toBe('abc123');
    expect(extractBearer('BEARER abc123')).toBe('abc123');
  });

  it('ignores spaces around the whole header', () => {
    expect(extractBearer('  Bearer abc123  ')).toBe('abc123');
  });

  it.each([
    ['missing header', undefined],
    ['empty', ''],
    ['other scheme', 'Basic abc123'],
    ['scheme only', 'Bearer'],
    ['scheme and spaces only', 'Bearer   '],
    ['extra words', 'Bearer abc def'],
    ['token with no scheme', 'abc123'],
    ['scheme glued to token', 'Bearerabc123'],
  ])('returns undefined for: %s', (_name, header) => {
    expect(extractBearer(header)).toBeUndefined();
  });
});

describe('step 1e: validateKeyName', () => {
  it('accepts a normal name and returns it', () => {
    expect(validateKeyName('production backend')).toEqual({ ok: true, name: 'production backend' });
  });

  it('trims spaces', () => {
    expect(validateKeyName('  ci  ')).toEqual({ ok: true, name: 'ci' });
  });

  it('accepts exactly 64 characters but not 65', () => {
    expect(validateKeyName('a'.repeat(64))).toEqual({ ok: true, name: 'a'.repeat(64) });
    expect(validateKeyName('a'.repeat(65)).ok).toBe(false);
  });

  it('measures length AFTER trimming', () => {
    expect(validateKeyName(' ' + 'a'.repeat(64) + ' ').ok).toBe(true);
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 42],
    ['an object', { name: 'x' }],
    ['an array', ['x']],
    ['empty string', ''],
    ['only spaces', '   '],
  ])('rejects %s with an issue at path "name"', (_label, input) => {
    const result = validateKeyName(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]?.path).toBe('name');
      expect(typeof result.issues[0]?.message).toBe('string');
    }
  });
});
