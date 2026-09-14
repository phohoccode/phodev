export type ShortTtlCacheAccess =
  | "hit"
  | "miss"
  | "expired"
  | "single_flight_wait";

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

/** A bounded one-value cache that also coalesces concurrent cache misses. */
export class ShortTtlSingleFlightCache<T> {
  private cached?: CacheEntry<T>;
  private inFlight?: Promise<T>;

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  getOrLoad(
    loader: () => Promise<T>,
    onAccess?: (access: ShortTtlCacheAccess) => void,
  ): Promise<T> {
    const now = this.now();
    if (this.cached && this.cached.expiresAt > now) {
      onAccess?.("hit");
      return Promise.resolve(this.cached.value);
    }
    if (this.inFlight) {
      onAccess?.("single_flight_wait");
      return this.inFlight;
    }

    onAccess?.(this.cached ? "expired" : "miss");
    const pending = Promise.resolve()
      .then(loader)
      .then((value) => {
        if (this.ttlMs > 0) {
          this.cached = {
            value,
            expiresAt: this.now() + this.ttlMs,
          };
        }
        return value;
      })
      .finally(() => {
        if (this.inFlight === pending) this.inFlight = undefined;
      });
    this.inFlight = pending;
    return pending;
  }

  invalidate(): void {
    this.cached = undefined;
  }
}
