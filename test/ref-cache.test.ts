import assert from "node:assert/strict";
import { test } from "node:test";
import { RefCache, type Lease } from "../src/ref-cache.ts";

/** A cache that counts how often each value was built and disposed. */
function setup() {
  const built: string[] = [];
  const disposed: string[] = [];
  const cache = new RefCache<string, string>((value) => disposed.push(value));
  return { cache, built, disposed, build: (key: string) => (built.push(key), `value for ${key}`) };
}

test("the same key is built once and shared", () => {
  const { cache, built, build } = setup();
  const first = cache.acquire("a", () => build("a"));
  const second = cache.acquire("a", () => build("a"));
  assert.equal(first.value, second.value);
  assert.deepEqual(built, ["a"]);
  assert.equal(cache.size, 1);
});

test("a value lives until its last lease is released", () => {
  const { cache, disposed, build } = setup();
  const first = cache.acquire("a", () => build("a"));
  const second = cache.acquire("a", () => build("a"));
  first.release();
  assert.equal(cache.size, 1, "still held by the second lease");
  assert.deepEqual(disposed, []);
  second.release();
  assert.equal(cache.size, 0);
  assert.deepEqual(disposed, ["value for a"]);
});

test("releasing a lease more than once is harmless", () => {
  const { cache, disposed, build } = setup();
  const lease = cache.acquire("a", () => build("a"));
  lease.release();
  lease.release();
  assert.deepEqual(disposed, ["value for a"]);
});

test("a disposed value is built again on the next acquire", () => {
  const { cache, built, build } = setup();
  cache.acquire("a", () => build("a")).release();
  const again = cache.acquire("a", () => build("a"));
  assert.deepEqual(built, ["a", "a"]);
  assert.equal(cache.size, 1);
  again.release();
});

test("keys are independent", () => {
  const { cache, disposed, build } = setup();
  const a = cache.acquire("a", () => build("a"));
  const b = cache.acquire("b", () => build("b"));
  assert.equal(cache.size, 2);
  a.release();
  assert.deepEqual(disposed, ["value for a"]);
  assert.equal(cache.size, 1);
  b.release();
  assert.equal(cache.size, 0);
});

test("a holder that only acquires when its key changes lets go after any number of renders", () => {
  // the pattern GlassPiece follows; it once acquired on every render instead,
  // which kept disposed filters alive for good
  const { cache, disposed, build } = setup();
  // held in an object: the closure below reassigns it
  const piece: { lease: Lease<string> | null; key: string | null } = { lease: null, key: null };
  const render = (next: string) => {
    if (next !== piece.key) {
      piece.lease?.release();
      piece.lease = cache.acquire(next, () => build(next));
      piece.key = next;
    }
  };
  render("a");
  for (let i = 0; i < 10; i++) render("a");
  assert.equal(cache.size, 1);
  render("b");
  assert.deepEqual(disposed, ["value for a"], "switching keys lets go of the old value");
  piece.lease?.release();
  assert.equal(cache.size, 0);
  assert.deepEqual(disposed, ["value for a", "value for b"]);
});
