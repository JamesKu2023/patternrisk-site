"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../demo/chart-demo-data.js");

test("both educational templates validate", () => {
  const all = D.listTemplates();
  assert.equal(all.length, 2);
  all.forEach((tpl) => {
    const v = D.validateTemplate(tpl);
    assert.equal(v.ok, true, tpl.id + ": " + v.errors.join("; "));
    assert.ok(v.buffer >= 1.25, tpl.id + " buffer");
    assert.equal(tpl.symbol, "DEMO-PERP");
    assert.equal(tpl.shares.tp1, 50);
    assert.equal(tpl.shares.tp2, 30);
    assert.equal(tpl.shares.tp3, 10);
    assert.equal(tpl.shares.runner, 10);
  });
});

test("head-and-shoulders top is a short template with a higher head", () => {
  const tpl = D.getTemplate("hs-top");
  assert.equal(tpl.side, "short");
  assert.ok(tpl.levels.head > tpl.levels.ls);
  assert.ok(tpl.levels.head > tpl.levels.rs);
  const headBar = tpl.candles[tpl.markers.find((m) => m.key === "head").index];
  assert.equal(headBar.high, tpl.levels.head);
  assert.ok(tpl.levels.stop > tpl.levels.ls, "short stop sits beyond the left shoulder");
});

test("inverse head-and-shoulders is a long template with a lower head", () => {
  const tpl = D.getTemplate("ihs-bottom");
  assert.equal(tpl.side, "long");
  assert.ok(tpl.levels.head < tpl.levels.ls);
  assert.ok(tpl.levels.head < tpl.levels.rs);
  const headBar = tpl.candles[tpl.markers.find((m) => m.key === "head").index];
  assert.equal(headBar.low, tpl.levels.head);
  assert.ok(tpl.levels.stop < tpl.levels.ls, "long stop sits beyond the left shoulder");
});

test("unknown template id falls back to the short top", () => {
  assert.equal(D.getTemplate("nope").id, "hs-top");
});
