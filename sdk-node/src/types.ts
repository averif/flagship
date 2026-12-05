import type { Flag } from '@flagship/evaluator';

export interface Snapshot {
  version: number;
  flags: Record<string, Flag>;
}

export interface FlagshipOptions {
  url: string;
  sdkKey?: string;
  liveUpdates?: boolean;

  pollIntervalMs?: number;

  maxBackoffMs?: number;

  requestTimeoutMs?: number;

  fetch?: typeof globalThis.fetch;

  random?: () => number;

  onChange?: (snapshot: Snapshot) => void;

  onError?: (error: unknown) => void;
}
