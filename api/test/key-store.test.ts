import { inspect } from 'node:util';
import { beforeEach, describe, expect, it } from 'vitest';
import { KeyStore } from '../src/key-store.js';
import { generateKey, looksLikeKey } from '../src/keys.js';

let clock: number;
let store: KeyStore;

beforeEach(() => {
  clock = 1_000;
  store = new KeyStore({ now: () => clock });
});

describe('step 2a: create', () => {
  it('returns a public record and a secret that looks like a key', () => {
    const { key, secret } = store.create('backend');
    expect(looksLikeKey(secret)).toBe(true);
    expect(key).toEqual({
      id: 'key_1',
      name: 'backend',
      prefix: secret.slice(0, 8),
      createdAt: 1_000,
      lastUsedAt: null,
      revokedAt: null,
    });
  });

  it('counts ids up: key_1, key_2, key_3', () => {
    expect(store.create('a').key.id).toBe('key_1');
    expect(store.create('b').key.id).toBe('key_2');
    expect(store.create('c').key.id).toBe('key_3');
  });

  it('gives every key a different secret', () => {
    const a = store.create('a').secret;
    const b = store.create('b').secret;
    expect(a).not.toBe(b);
  });

  it('uses the injected generator and clock', () => {
    const fixed = generateKey(new Uint8Array(24).fill(7));
    const custom = new KeyStore({ now: () => 42, generate: () => fixed });
    const { key, secret } = custom.create('x');
    expect(secret).toBe(fixed);
    expect(key.createdAt).toBe(42);
  });

  it('never returns the hash or the secret inside the public record', () => {
    const { key, secret } = store.create('backend');
    expect(key).not.toHaveProperty('hash');
    expect(JSON.stringify(key)).not.toContain(secret);
  });

  it('never keeps the plain-text secret anywhere in the store', () => {
    const { secret } = store.create('backend');
    expect(inspect(store, { depth: 10 })).not.toContain(secret);
  });
});

describe('step 2b: list', () => {
  it('is empty at first', () => {
    expect(store.list()).toEqual([]);
  });

  it('lists keys in creation order without hashes', () => {
    store.create('a');
    store.create('b');
    const list = store.list();
    expect(list.map((key) => key.name)).toEqual(['a', 'b']);
    for (const key of list) expect(key).not.toHaveProperty('hash');
  });

  it('returns copies: editing the result does not change the store', () => {
    store.create('a');
    const list = store.list();
    list[0]!.name = 'hacked';
    list.pop();
    expect(store.list().map((key) => key.name)).toEqual(['a']);
  });

  it('the record returned by create is a copy too', () => {
    const { key } = store.create('a');
    key.name = 'hacked';
    expect(store.list()[0]?.name).toBe('a');
  });
});

describe('step 2c: verify', () => {
  it('accepts a secret that create() handed out', () => {
    const { key, secret } = store.create('backend');
    expect(store.verify(secret)).toEqual({ ...key, lastUsedAt: 1_000 });
  });

  it('rejects an unknown secret', () => {
    store.create('backend');
    expect(store.verify(generateKey())).toBeUndefined();
    expect(store.verify('')).toBeUndefined();
    expect(store.verify('nonsense')).toBeUndefined();
  });

  it('rejects a secret that only differs by one character', () => {
    const { secret } = store.create('backend');
    const last = secret.endsWith('0') ? '1' : '0';
    expect(store.verify(secret.slice(0, -1) + last)).toBeUndefined();
  });

  it('records lastUsedAt on success', () => {
    const { secret } = store.create('backend');
    clock = 5_000;
    store.verify(secret);
    expect(store.list()[0]?.lastUsedAt).toBe(5_000);
    clock = 9_000;
    store.verify(secret);
    expect(store.list()[0]?.lastUsedAt).toBe(9_000);
  });

  it('does not touch anything when the check fails', () => {
    const { secret } = store.create('backend');
    clock = 5_000;
    store.verify(generateKey());
    expect(store.list()[0]?.lastUsedAt).toBeNull();
    store.revoke('key_1');
    clock = 6_000;
    store.verify(secret);
    expect(store.list()[0]?.lastUsedAt).toBeNull();
  });

  it('tells apart several keys', () => {
    const a = store.create('a');
    const b = store.create('b');
    expect(store.verify(a.secret)?.id).toBe('key_1');
    expect(store.verify(b.secret)?.id).toBe('key_2');
  });
});

describe('step 2d: revoke', () => {
  it('returns false for an unknown id', () => {
    expect(store.revoke('key_99')).toBe(false);
  });

  it('stops the key from verifying', () => {
    const { secret } = store.create('backend');
    expect(store.revoke('key_1')).toBe(true);
    expect(store.verify(secret)).toBeUndefined();
  });

  it('sets revokedAt, and the key stays in the list', () => {
    store.create('backend');
    clock = 7_000;
    store.revoke('key_1');
    expect(store.list()).toHaveLength(1);
    expect(store.list()[0]?.revokedAt).toBe(7_000);
  });

  it('is idempotent and keeps the first revokedAt', () => {
    store.create('backend');
    clock = 7_000;
    store.revoke('key_1');
    clock = 8_000;
    expect(store.revoke('key_1')).toBe(true);
    expect(store.list()[0]?.revokedAt).toBe(7_000);
  });

  it('only revokes the key you named', () => {
    const a = store.create('a');
    const b = store.create('b');
    store.revoke('key_1');
    expect(store.verify(a.secret)).toBeUndefined();
    expect(store.verify(b.secret)).toBeDefined();
  });
});
