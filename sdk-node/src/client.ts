import { evaluate, type User, type Value } from '@flagship/evaluator';
import type { FlagshipOptions, Snapshot } from './types.js';

export class FlagshipClient {
  private readonly options: Required<
    Pick<
      FlagshipOptions,
      | 'url'
      | 'pollIntervalMs'
      | 'maxBackoffMs'
      | 'requestTimeoutMs'
      | 'fetch'
      | 'random'
    >
  > &
    Pick<FlagshipOptions, 'sdkKey' | 'liveUpdates' | 'onChange' | 'onError'>;

  private snapshot: Snapshot | undefined;
  private etag: string | undefined;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private controller: AbortController | undefined;
  private streamController: AbortController | undefined;
  private refreshRequested = false;
  private started = false;
  private closed = false;
  private startPromise: Promise<void> | undefined;

  constructor(options: FlagshipOptions) {
    this.options = {
      ...options,
      url: options.url.replace(/\/+$/, ''),
      pollIntervalMs: options.pollIntervalMs ?? 5000,
      maxBackoffMs: options.maxBackoffMs ?? 60_000,
      requestTimeoutMs: options.requestTimeoutMs ?? 10_000,
      fetch: options.fetch ?? globalThis.fetch.bind(globalThis),
      random: options.random ?? Math.random,
    };
  }

  start(): Promise<void> {
    if (this.closed) {
      return Promise.resolve();
    }

    if (this.startPromise) {
      return this.startPromise;
    }

    this.started = true;
    this.startPromise = this.poll();

    return this.startPromise;
  }

  get(key: string, user: User, defaultValue: Value): Value {
    const flags = this.snapshot?.flags;

    if (!flags || !Object.hasOwn(flags, key)) {
      return defaultValue;
    }

    const flag = flags[key];

    if (flag === undefined) {
      return defaultValue;
    }

    return evaluate(flag, user);
  }

  isOn(key: string, user: User): boolean {
    return this.get(key, user, false) === true;
  }

  close(): void {
    if (this.closed) {
      return;
    }

    this.closed = true;

    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }

    this.controller?.abort();
    this.streamController?.abort();
    this.controller = undefined;
  }

  private async poll(): Promise<void> {
    if (this.closed) {
      return;
    }

    let succeeded = false;

    const controller = new AbortController();
    this.controller = controller;

    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      timeout = setTimeout(() => {
        controller.abort();
      }, this.options.requestTimeoutMs);

      const headers: Record<string, string> = {};
      if (this.options.sdkKey) {
        headers.Authorization = `Bearer ${this.options.sdkKey}`;
      }

      if (this.etag !== undefined) {
        headers['If-None-Match'] = this.etag;
      }

      const response = await this.options.fetch(
        `${this.options.url}/snapshot`,
        {
          method: 'GET',
          headers,
          signal: controller.signal,
        }
      );

      if (response.status === 304) {
        succeeded = true;
        this.failures = 0;
        return;
      }

      if (!response.ok) {
        throw new Error(`Snapshot request failed: HTTP ${response.status}`);
      }

      const body: unknown = await response.json();

      if (!this.isSnapshot(body)) {
        throw new Error('Invalid snapshot response');
      }

      if (this.closed) {
        return;
      }

      this.snapshot = body;
      this.etag = response.headers.get('ETag') ?? undefined;
      this.failures = 0;
      succeeded = true;

      try {
        this.options.onChange?.(body);
      } catch (error) {
        this.reportError(error);
      }
    } catch (error) {
      if (this.closed) {
        return;
      }

      this.failures++;
      this.reportError(error);
    } finally {
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }

      if (this.controller === controller) {
        this.controller = undefined;
      }

      if (!this.closed && this.started) {
        if (succeeded && this.options.sdkKey && this.options.liveUpdates !== false) {
          void this.listen(this.options.sdkKey);
        }
        const delay = succeeded
          ? (this.refreshRequested ? 0 : this.options.pollIntervalMs)
          : Math.min(
              this.options.maxBackoffMs,
              this.options.pollIntervalMs * 2 ** this.failures
            ) * this.options.random();

        this.refreshRequested = false;
        this.timer = setTimeout(() => {
          this.timer = undefined;
          void this.poll();
        }, delay);
      }
    }
  }

  private async listen(sdkKey: string): Promise<void> {
    if (this.streamController) return;
    const controller = new AbortController();
    this.streamController = controller;
    const timeout = setTimeout(() => controller.abort(), this.options.requestTimeoutMs);

    try {
      const response = await this.options.fetch(`${this.options.url}/events`, {
        headers: { Authorization: `Bearer ${sdkKey}`, Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok || !response.body || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
        await response.body?.cancel();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (!this.closed) {
          const { done, value } = await reader.read();
          if (done || this.closed) break;
          const lines = (buffer + decoder.decode(value, { stream: true })).split('\n');
          buffer = lines.pop() ?? '';
          if (buffer.length > 4096) break;
          for (const line of lines) {
            const match = /^data: (\d+)\r?$/.exec(line);
            if (!match || Number(match[1]) === this.snapshot?.version) continue;
            if (this.controller) {
              this.refreshRequested = true;
            } else {
              clearTimeout(this.timer);
              this.timer = undefined;
              void this.poll();
            }
          }
        }
      } finally {
        await reader.cancel();
      }
    } catch {
      // Polling continues when the event stream is unavailable.
    } finally {
      clearTimeout(timeout);
      controller.abort();
      this.streamController = undefined;
    }
  }

  private isSnapshot(input: unknown): input is Snapshot {
    if (
      typeof input !== 'object' ||
      input === null ||
      Array.isArray(input)
    ) {
      return false;
    }

    const value = input as Record<string, unknown>;
    const flags = value.flags;

    return (
      typeof value.version === 'number' &&
      Number.isFinite(value.version) &&
      typeof flags === 'object' &&
      flags !== null &&
      !Array.isArray(flags)
    );
  }

  private reportError(error: unknown): void {
    try {
      this.options.onError?.(error);
    } catch {
    }
  }
}

export type { Snapshot };
