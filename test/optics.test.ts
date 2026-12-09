import assert from "node:assert/strict";
import { test } from "node:test";
import { borderDistance, type BorderField } from "../src/geometry.ts";
import { LUT_SIZE, profiles, refract, sampleDisplacement, type Profile } from "../src/optics.ts";

const ALL: Profile[] = ["circle", "squircle", "concave", "lip"];
/** Rims that rise from the border: the bowl starts high instead, the lip returns to it. */
const RISING: Profile[] = ["circle", "squircle"];
const glass = { bezel: 36, thickness: 24, ior: 1.5 };
/** Optics for a named profile, e.g. `o("squircle", { ior: 2 })`. */
const o = (profile: Profile, over: Partial<typeof glass> = {}) => ({ ...glass, ...over, profile: profiles[profile] });

test("a rim rises from the border to the flat centre; the bowl is its complement", () => {
  for (const name of ["circle", "squircle"] as const) {
    assert.equal(profiles[name](0), 0, `${name} starts at the border`);
    assert.ok(Math.abs(profiles[name](1) - 1) < 1e-12, `${name} reaches full height`);
  }
  assert.equal(profiles.concave(0), 1);
  assert.equal(profiles.concave(1), 0);
  for (const name of ALL) {
    for (const x of [0.1, 0.5, 0.9]) {
      assert.ok(profiles[name](x) >= 0 && profiles[name](x) <= 1, `${name} stays between 0 and 1`);
    }
  }
});

test("the lip is a raised ring: it starts and ends at floor level with a crest between", () => {
  const lip = profiles.lip;
  assert.equal(lip(0), 0);
  assert.equal(lip(1), 0);
  const crest = Array.from({ length: 101 }, (_, i) => lip(i / 100));
  assert.ok(Math.max(...crest) > 0.5);
  assert.ok(Math.max(...crest) < 1, "a dip remains in the middle");
});

test("nothing bends on the flat part", () => {
  for (const profile of ALL) {
    for (const x of [1, 1.5]) {
      assert.deepEqual(refract(o(profile), x), { tilt: 0, shift: 0 });
    }
  }
});

test("a rising rim does not bend right at the border, where it has no height", () => {
  for (const profile of RISING) {
    assert.equal(refract(o(profile), 0).shift, 0);
  }
});

test("convex rims pull towards the centre, a bowl pushes out", () => {
  for (const x of [0.1, 0.3, 0.6, 0.9]) {
    assert.ok(refract(o("squircle"), x).shift > 0, `squircle at ${x}`);
    assert.ok(refract(o("circle"), x).shift > 0, `circle at ${x}`);
    assert.ok(refract(o("concave"), x).shift < 0, `concave at ${x}`);
  }
});

test("the surface tilt equals the slope angle of the profile", () => {
  const { tilt } = refract(o("circle"), 0.5);
  // circle: h = sqrt(1 - (1 - x)^2), slope at 0.5 is 1 / sqrt(3); scaled by thickness / bezel
  const m = (1 / Math.sqrt(3)) * (glass.thickness / glass.bezel);
  assert.ok(Math.abs(tilt - m / Math.hypot(1, m)) < 1e-6);
});

test("a denser glass bends the ray more towards the tilted normal", () => {
  const shift = (ior: number) => refract(o("squircle", { ior }), 0.3).shift;
  assert.ok(shift(1.1) < shift(1.5));
  assert.ok(shift(1.5) < shift(2.4));
});

test("thicker glass bends more", () => {
  const shift = (thickness: number) => refract(o("squircle", { thickness }), 0.7).shift;
  assert.ok(shift(12) < shift(24));
  assert.ok(shift(24) < shift(48));
});

test("matches the paraxial approximation where the slope is gentle", () => {
  // for a small tilt: shift ≈ thickness · h · (1 − 1/n) · slope
  const profile = profiles.squircle;
  const x = 0.85;
  const d = 1e-5;
  const slope = (profile(x + d) - profile(x - d)) / (2 * d);
  const expected = glass.thickness * profile(x) * (1 - 1 / glass.ior) * slope * (glass.thickness / glass.bezel);
  const actual = refract({ ...glass, profile }, x).shift;
  assert.ok(Math.abs(actual - expected) / expected < 0.001, `${actual} vs ${expected}`);
});

test("the lookup table spans the bezel and is normalised by its largest shift", () => {
  const { shift, tilt, max } = sampleDisplacement(o("lip"));
  assert.equal(shift.length, LUT_SIZE);
  assert.equal(tilt.length, LUT_SIZE);
  assert.equal(shift[0], 0);
  assert.equal(shift.at(-1), 0);
  assert.equal(max, Math.max(...shift.map(Math.abs)));
  assert.ok(max > 0);
});

test("a circle is measured from its rim in every direction", () => {
  const out: BorderField = { dist: 0, ux: 0, uy: 0 };
  const circle = { width: 100, height: 100, radius: 50 };
  borderDistance(circle, 50, 50, out);
  assert.equal(out.dist, 50);
  borderDistance(circle, 50, 10, out);
  assert.deepEqual(out, { dist: 10, ux: 0, uy: 1 });
  borderDistance(circle, 90, 50, out);
  assert.deepEqual(out, { dist: 10, ux: -1, uy: 0 });
  borderDistance(circle, 95, 95, out);
  assert.ok(out.dist < 0, "outside the shape");
  assert.ok(Math.abs(Math.hypot(out.ux, out.uy) - 1) < 1e-9, "the direction is a unit vector");
});

test("a rounded rectangle: straight edges, corners, and the flat middle", () => {
  const out: BorderField = { dist: 0, ux: 0, uy: 0 };
  const rect = { width: 200, height: 100, radius: 20 };
  borderDistance(rect, 100, 5, out);
  assert.deepEqual(out, { dist: 5, ux: 0, uy: 1 });
  borderDistance(rect, 5, 50, out);
  assert.deepEqual(out, { dist: 5, ux: 1, uy: 0 });
  borderDistance(rect, 100, 50, out);
  assert.equal(out.dist, 50);
  // (5, 5) sits 1.21 px outside the corner arc
  borderDistance(rect, 5, 5, out);
  assert.ok(Math.abs(out.dist + 1.2132) < 1e-3);
  assert.ok(out.ux > 0 && out.uy > 0);
  // exactly on the corner-arc centre must not divide by zero
  borderDistance(rect, 20, 20, out);
  assert.equal(out.dist, 20);
});

test("a pill is a rounded rectangle whose radius is half its height", () => {
  const out: BorderField = { dist: 0, ux: 0, uy: 0 };
  const pill = { width: 320, height: 60, radius: 30 };
  borderDistance(pill, 160, 30, out);
  assert.equal(out.dist, 30);
  borderDistance(pill, 6, 30, out);
  assert.deepEqual(out, { dist: 6, ux: 1, uy: 0 });
});
