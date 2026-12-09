/**
 * A handle on a cached value. Hold it for as long as the value is in use and
 * release it once; the value is disposed when the last holder does.
 */
export interface Lease<T> {
  readonly value: T;
  release(): void;
}

/**
 * Shares expensive values between users that ask for the same key.
 *
 * Holders acquire only when their key changes and keep the lease until they
 * switch or stop: acquiring again on every render would inflate the count and
 * the value would never be disposed.
 */
export class RefCache<K, T> {
  private readonly entries = new Map<K, { value: T; refs: number }>();
  private readonly dispose: (value: T) => void;

  constructor(dispose: (value: T) => void) {
    this.dispose = dispose;
  }

  /** Values currently held by at least one lease. */
  get size(): number {
    return this.entries.size;
  }

  acquire(key: K, build: () => T): Lease<T> {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { value: build(), refs: 0 };
      this.entries.set(key, entry);
    }
    entry.refs++;
    let held = true;
    return {
      value: entry.value,
      release: () => {
        if (!held) return;
        held = false;
        if (--entry.refs > 0) return;
        this.entries.delete(key);
        this.dispose(entry.value);
      },
    };
  }
}
