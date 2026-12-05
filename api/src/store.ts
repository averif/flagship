import type { Flag, Snapshot } from './types.js';

export class FlagStore {
  private flags = new Map<string, Flag>();
  private _version = 0;

  list(): Flag[] {
    return Array.from(this.flags.values()).map((flag) =>
      structuredClone(flag)
    );
  }

  get(key: string): Flag | undefined {
    const flag = this.flags.get(key);

    return flag === undefined ? undefined : structuredClone(flag);
  }

  create(flag: Flag): boolean {
    if (this.flags.has(flag.key)) {
      return false;
    }

    this.flags.set(flag.key, structuredClone(flag));
    this._version++;

    return true;
  }

  update(key: string, flag: Flag): boolean {
    if (!this.flags.has(key)) {
      return false;
    }

    const updatedFlag = structuredClone({
      ...flag,
      key,
    });

    this.flags.set(key, updatedFlag);
    this._version++;

    return true;
  }

  delete(key: string): boolean {
    if (!this.flags.has(key)) {
      return false;
    }

    this.flags.delete(key);
    this._version++;

    return true;
  }

  get version(): number {
    return this._version;
  }

  snapshot(): Snapshot {
    const flags = Object.fromEntries(
      Array.from(this.flags, ([key, flag]) => [key, structuredClone(flag)]),
    );

    return {
      version: this._version,
      flags,
    };
  }
}
