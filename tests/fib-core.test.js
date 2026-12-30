// Unit tests for fib-calculator/fib-core.js — run: node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../fib-calculator/fib-core.js");

const approx = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + " != " + b);

test("short retracement: B + ratio × (A − B)", () => {
  const r = F.fibSetup({ dir: "short", a: 100, b: 90 });
  assert.equal(r.ok, true);
  approx(r.range, 10);
  const by = Object.fromEntries(r.retracements.map((x) => [x.ratio, x.price]));
  approx(by[0.236], 92.36);
  approx(by[0.382], 93.82);
  approx(by[0.5], 95);
  approx(by[0.618], 96.18);
  approx(by[0.786], 97.86);
  approx(r.golden.lo, 93.82);
  approx(r.golden.hi, 95);
  approx(r.split.p40, 93.82);
  approx(r.split.p60, 95);
  assert.equal(r.retracements.filter((x) => x.golden).map((x) => x.ratio).join(","), "0.382,0.5");
  assert.equal(r.extensions, null);
});

test("long retracement: B − ratio × (B − A)", () => {
  const r = F.fibSetup({ dir: "long", a: 100, b: 110 });
  assert.equal(r.ok, true);
  const by = Object.fromEntries(r.retracements.map((x) => [x.ratio, x.price]));
  approx(by[0.236], 107.64);
  approx(by[0.382], 106.18);
  approx(by[0.5], 105);
  approx(by[0.618], 103.82);
  approx(by[0.786], 102.14);
  approx(r.split.p40, 106.18);
  approx(r.split.p60, 105);
});

test("3-point extension uses C + ratio × (B − A)", () => {
  const short = F.fibSetup({ dir: "short", a: 100, b: 90, c: 95 });
  assert.equal(short.ok, true);
  const s = Object.fromEntries(short.extensions.map((x) => [x.ratio, x.price]));
  approx(s[1.0], 85);
  approx(s[1.272], 82.28);
  approx(s[1.618], 78.82);
  approx(s[2.0], 75);
  approx(s[2.618], 68.82);
  assert.equal(short.extensions[0].tp1, true);

  const long = F.fibSetup({ dir: "long", a: 100, b: 110, c: 105 });
  const l = Object.fromEntries(long.extensions.map((x) => [x.ratio, x.price]));
  approx(l[1.0], 115);
  approx(l[1.272], 117.72);
  approx(l[1.618], 121.18);
  approx(l[2.0], 125);
  approx(l[2.618], 131.18);
});

test("ATR gate: |B − A| ≥ 1.5 × ATR", () => {
  const pass = F.fibSetup({ dir: "short", a: 100, b: 90, atr: 6 });
  assert.equal(pass.atrCheck.pass, true);
  approx(pass.atrCheck.threshold, 9);
  const fail = F.fibSetup({ dir: "short", a: 100, b: 90, atr: 7 });
  assert.equal(fail.atrCheck.pass, false);
  approx(fail.atrCheck.threshold, 10.5);
  const edge = F.fibSetup({ dir: "long", a: 100, b: 110, atr: 10 / 1.5 });
  assert.equal(edge.atrCheck.pass, true);
});

test("fib validation: direction vs A/B, optional C and ATR", () => {
  assert.equal(F.fibSetup({ dir: "short", a: 100, b: 110 }).ok, false);
  assert.ok(F.fibSetup({ dir: "short", a: 100, b: 110 }).errors.includes("shortAB"));
  assert.equal(F.fibSetup({ dir: "long", a: 100, b: 90 }).ok, false);
  assert.ok(F.fibSetup({ dir: "long", a: 100, b: 90 }).errors.includes("longAB"));
  assert.ok(F.fibSetup({ dir: "short", a: 0, b: 90 }).errors.includes("price"));
  assert.ok(F.fibSetup({ dir: "short", a: 100, b: 90, c: 89 }).errors.includes("shortC"));
  assert.ok(F.fibSetup({ dir: "long", a: 100, b: 110, c: 111 }).errors.includes("longC"));
  assert.ok(F.fibSetup({ dir: "short", a: 100, b: 90, atr: 0 }).errors.includes("atr"));
  const outside = F.fibSetup({ dir: "short", a: 100, b: 90, c: 101 });
  assert.equal(outside.ok, true);
  assert.equal(outside.cOutside, true);
});

test("rolling compound: 8% risk, 2R, 3 stages from 100 USDT", () => {
  const p = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 10, entry: 100, stop: 98,
    targetR: 2, stages: 3, mmrPct: 0.4, dir: "long"
  });
  assert.equal(p.ok, true);
  assert.equal(p.rows.length, 3);
  approx(p.rows[0].startEquity, 100);
  approx(p.rows[0].riskUsdt, 8);
  approx(p.rows[0].qty, 4);
  approx(p.rows[0].profit, 16);
  approx(p.rows[0].endEquity, 116);
  approx(p.rows[1].startEquity, 116);
  approx(p.rows[1].riskUsdt, 9.28);
  approx(p.rows[1].profit, 18.56);
  approx(p.rows[1].endEquity, 134.56);
  approx(p.rows[2].startEquity, 134.56);
  approx(p.rows[2].riskUsdt, 10.7648);
  approx(p.rows[2].profit, 21.5296);
  approx(p.rows[2].endEquity, 156.0896);
  approx(p.finalEquity, 156.0896);
});

test("isolated liquidation and ≥ 1.25× buffer pass / fail", () => {
  const pass = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 10, entry: 100, stop: 98,
    targetR: 2, stages: 1, mmrPct: 0.4, dir: "long"
  });
  const liq = 100 * (1 - 1 / 10) / (1 - 0.004);
  approx(pass.liq, liq);
  approx(pass.buffer, Math.abs(100 - liq) / 2);
  assert.equal(pass.bufferPass, true);
  assert.ok(pass.buffer >= 1.25);

  const fail = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 25, entry: 100, stop: 95,
    targetR: 2, stages: 1, mmrPct: 0.4, dir: "long"
  });
  const liqFail = 100 * (1 - 1 / 25) / (1 - 0.004);
  approx(fail.liq, liqFail);
  assert.ok(fail.liq > 95, "liquidation is reached before the stop");
  assert.equal(fail.stopBeyondLiq, false);
  assert.equal(fail.bufferPass, false);

  const short = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 10, entry: 100, stop: 102,
    targetR: 2, stages: 1, mmrPct: 0.4, dir: "short"
  });
  const liqShort = 100 * (1 + 1 / 10) / (1 + 0.004);
  approx(short.liq, liqShort);
  assert.equal(short.dir, "short");
  assert.equal(short.bufferPass, true);
});

test("stop distance % fills the stop; direction inferred from stop price", () => {
  const fromPct = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 10, entry: 100, stopDistPct: 2,
    targetR: 2, stages: 1, mmrPct: 0.4, dir: "long"
  });
  assert.equal(fromPct.ok, true);
  approx(fromPct.stop, 98);
  approx(fromPct.stopDistPct, 2);

  const inferred = F.rollingPlan({
    capital: 100, riskPct: 8, leverage: 10, entry: 100, stop: 102,
    targetR: 2, stages: 2, mmrPct: 0.4
  });
  assert.equal(inferred.ok, true);
  assert.equal(inferred.dir, "short");
});

test("rolling validation: stages 1–6, risk, leverage, stop side", () => {
  const base = { capital: 100, riskPct: 8, leverage: 10, entry: 100, stop: 98, targetR: 2, stages: 3, mmrPct: 0.4, dir: "long" };
  assert.ok(F.rollingPlan(Object.assign({}, base, { stages: 0 })).errors.includes("stages"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { stages: 7 })).errors.includes("stages"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { stages: 2.5 })).errors.includes("stages"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { riskPct: 0 })).errors.includes("riskPct"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { leverage: 0.5 })).errors.includes("leverage"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { stop: 101 })).errors.includes("longStop"));
  assert.ok(F.rollingPlan(Object.assign({}, base, { dir: "short", stop: 98 })).errors.includes("shortStop"));
  const six = F.rollingPlan(Object.assign({}, base, { stages: 6 }));
  assert.equal(six.ok, true);
  assert.equal(six.rows.length, 6);
});

test("helpers: retrace, extension, stop from distance, liq price", () => {
  approx(F.retracePrice(100, 90, 0.382), 93.82);
  approx(F.extensionPrice(100, 90, 95, 1.618), 78.82);
  approx(F.stopFromDistance("long", 200, 1.5), 197);
  approx(F.stopFromDistance("short", 200, 1.5), 203);
  assert.equal(F.inferDirFromStop(100, 98), "long");
  assert.equal(F.inferDirFromStop(100, 102), "short");
  approx(F.liqPrice("long", 100, 10, 0.004), 100 * 0.9 / 0.996);
});
