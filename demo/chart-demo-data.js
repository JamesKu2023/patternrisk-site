/**
 * Synthetic educational OHLCV for the PatternRisk landing-page chart demo.
 * Deterministic, fully local — no market API. Not live prices and not a trade record.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PatternRiskDemoData = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var HOUR = 3600;
  var START = Date.UTC(2026, 10, 2, 0, 0, 0) / 1000; // 2026-11-02 00:00 UTC
  var BUFFER_MIN = 1.25;
  var TP_SHARES = { tp1: 50, tp2: 30, tp3: 10, runner: 10 };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function interpolatePath(waypoints, rng) {
    var closes = [];
    for (var w = 0; w < waypoints.length - 1; w++) {
      var a = waypoints[w];
      var b = waypoints[w + 1];
      var span = b.i - a.i;
      for (var i = a.i; i < b.i; i++) {
        var t = span === 0 ? 1 : (i - a.i) / span;
        var ease = t * t * (3 - 2 * t);
        var noise = (rng() - 0.5) * (a.noise || 0.55);
        closes[i] = lerp(a.p, b.p, ease) + noise;
      }
    }
    var last = waypoints[waypoints.length - 1];
    closes[last.i] = last.p;
    return closes;
  }

  function buildCandles(closes, rng, volumes, pins) {
    var candles = [];
    var prev = closes[0];
    for (var i = 0; i < closes.length; i++) {
      var close = round2(closes[i]);
      var open = round2(i === 0 ? close - 0.18 : prev);
      var wick = 0.22 + rng() * 0.55;
      var high = round2(Math.max(open, close) + wick * (0.35 + rng() * 0.65));
      var low = round2(Math.min(open, close) - wick * (0.35 + rng() * 0.65));
      if (high < Math.max(open, close)) high = round2(Math.max(open, close));
      if (low > Math.min(open, close)) low = round2(Math.min(open, close));
      candles.push({
        time: START + i * HOUR,
        open: open,
        high: high,
        low: low,
        close: close,
        volume: Math.round(volumes[i])
      });
      prev = close;
    }
    Object.keys(pins).forEach(function (idx) {
      var i = Number(idx);
      var pin = pins[idx];
      var c = candles[i];
      if (pin.high != null) c.high = pin.high;
      if (pin.low != null) c.low = pin.low;
      if (pin.close != null) c.close = pin.close;
      if (c.high < Math.max(c.open, c.close)) c.high = round2(Math.max(c.open, c.close));
      if (c.low > Math.min(c.open, c.close)) c.low = round2(Math.min(c.open, c.close));
    });
    return candles;
  }

  function volumeCurve(n, rng, spikes) {
    var v = [];
    for (var i = 0; i < n; i++) {
      var base = 820 + Math.sin(i / 7) * 90 + rng() * 160;
      v.push(base);
    }
    spikes.forEach(function (s) {
      for (var k = -1; k <= 1; k++) {
        var i = s.i + k;
        if (i >= 0 && i < n) v[i] *= s.mult * (k === 0 ? 1 : 0.72);
      }
    });
    return v;
  }

  function bufferMultiple(entry, stop, liq) {
    var risk = Math.abs(entry - stop);
    if (risk === 0) return 0;
    return Math.abs(liq - entry) / risk;
  }

  function hsTop() {
    var rng = mulberry32(20261102);
    var n = 112;
    var waypoints = [
      { i: 0, p: 93.4, noise: 0.42 },
      { i: 10, p: 97.8, noise: 0.48 },
      { i: 18, p: 104.6, noise: 0.5 },
      { i: 23, p: 107.55, noise: 0.28 },
      { i: 28, p: 103.2, noise: 0.4 },
      { i: 33, p: 100.35, noise: 0.28 },
      { i: 38, p: 105.8, noise: 0.46 },
      { i: 44, p: 113.15, noise: 0.3 },
      { i: 50, p: 106.4, noise: 0.42 },
      { i: 55, p: 100.22, noise: 0.26 },
      { i: 60, p: 104.1, noise: 0.4 },
      { i: 64, p: 106.95, noise: 0.26 },
      { i: 69, p: 102.4, noise: 0.38 },
      { i: 73, p: 99.55, noise: 0.3 },
      { i: 78, p: 96.1, noise: 0.42 },
      { i: 84, p: 93.05, noise: 0.36 },
      { i: 90, p: 89.4, noise: 0.4 },
      { i: 96, p: 85.95, noise: 0.34 },
      { i: 102, p: 83.15, noise: 0.32 },
      { i: 111, p: 80.85, noise: 0.38 }
    ];
    var closes = interpolatePath(waypoints, rng);
    closes[23] = 107.42;
    closes[33] = 100.28;
    closes[44] = 113.05;
    closes[55] = 100.18;
    closes[64] = 106.88;
    closes[73] = 99.48;
    var volumes = volumeCurve(n, rng, [
      { i: 23, mult: 1.35 },
      { i: 44, mult: 1.85 },
      { i: 64, mult: 1.12 },
      { i: 73, mult: 2.15 }
    ]);
    var candles = buildCandles(closes, rng, volumes, {
      23: { high: 108.4, close: 107.42 },
      44: { high: 114.2, close: 113.05 },
      64: { high: 107.8, close: 106.88 },
      33: { low: 99.92 },
      55: { low: 99.86 },
      73: { close: 99.48, low: 99.12 }
    });

    var neckline = 100.0;
    var entry = 99.7;
    var stop = 109.4;
    var risk = stop - entry;
    var liq = round2(entry + risk * 1.42);
    var height = 114.2 - neckline;
    var levels = {
      ls: 108.4,
      head: 114.2,
      rs: 107.8,
      neckline: neckline,
      entry: entry,
      stop: stop,
      liq: liq,
      tp1: round2(neckline - height * 0.5),
      tp2: round2(neckline - height * 1.0),
      tp3: round2(neckline - height * 1.25),
      runner: round2(neckline - height * 1.45)
    };

    return pack("hs-top", "short", candles, levels, {
      ls: 23,
      head: 44,
      rs: 64,
      entry: 73
    });
  }

  function inverseHs() {
    var rng = mulberry32(20261118);
    var n = 112;
    var waypoints = [
      { i: 0, p: 106.6, noise: 0.42 },
      { i: 10, p: 102.4, noise: 0.48 },
      { i: 18, p: 95.5, noise: 0.5 },
      { i: 23, p: 92.45, noise: 0.28 },
      { i: 28, p: 96.8, noise: 0.4 },
      { i: 33, p: 99.68, noise: 0.28 },
      { i: 38, p: 94.2, noise: 0.46 },
      { i: 44, p: 86.85, noise: 0.3 },
      { i: 50, p: 93.6, noise: 0.42 },
      { i: 55, p: 99.78, noise: 0.26 },
      { i: 60, p: 95.9, noise: 0.4 },
      { i: 64, p: 93.05, noise: 0.26 },
      { i: 69, p: 97.6, noise: 0.38 },
      { i: 73, p: 100.45, noise: 0.3 },
      { i: 78, p: 103.9, noise: 0.42 },
      { i: 84, p: 106.95, noise: 0.36 },
      { i: 90, p: 110.6, noise: 0.4 },
      { i: 96, p: 114.05, noise: 0.34 },
      { i: 102, p: 116.85, noise: 0.32 },
      { i: 111, p: 119.15, noise: 0.38 }
    ];
    var closes = interpolatePath(waypoints, rng);
    closes[23] = 92.58;
    closes[33] = 99.72;
    closes[44] = 86.95;
    closes[55] = 99.82;
    closes[64] = 93.12;
    closes[73] = 100.52;
    var volumes = volumeCurve(n, rng, [
      { i: 23, mult: 1.32 },
      { i: 44, mult: 1.9 },
      { i: 64, mult: 1.1 },
      { i: 73, mult: 2.2 }
    ]);
    var candles = buildCandles(closes, rng, volumes, {
      23: { low: 91.6, close: 92.58 },
      44: { low: 85.8, close: 86.95 },
      64: { low: 92.2, close: 93.12 },
      33: { high: 100.08 },
      55: { high: 100.14 },
      73: { close: 100.52, high: 100.88 }
    });

    var neckline = 100.0;
    var entry = 100.3;
    var stop = 90.7;
    var risk = entry - stop;
    var liq = round2(entry - risk * 1.42);
    var height = neckline - 85.8;
    var levels = {
      ls: 91.6,
      head: 85.8,
      rs: 92.2,
      neckline: neckline,
      entry: entry,
      stop: stop,
      liq: liq,
      tp1: round2(neckline + height * 0.5),
      tp2: round2(neckline + height * 1.0),
      tp3: round2(neckline + height * 1.25),
      runner: round2(neckline + height * 1.45)
    };

    return pack("ihs-bottom", "long", candles, levels, {
      ls: 23,
      head: 44,
      rs: 64,
      entry: 73
    });
  }

  function pack(id, side, candles, levels, idx) {
    var markers = [
      { key: "ls", index: idx.ls, time: candles[idx.ls].time, price: levels.ls },
      { key: "head", index: idx.head, time: candles[idx.head].time, price: levels.head },
      { key: "rs", index: idx.rs, time: candles[idx.rs].time, price: levels.rs },
      { key: "entry", index: idx.entry, time: candles[idx.entry].time, price: levels.entry }
    ];
    return {
      id: id,
      side: side,
      symbol: "DEMO-PERP",
      timeframe: "1H",
      candles: candles,
      levels: levels,
      markers: markers,
      shares: TP_SHARES,
      bufferMin: BUFFER_MIN,
      buffer: round2(bufferMultiple(levels.entry, levels.stop, levels.liq) * 100) / 100
    };
  }

  function getTemplate(id) {
    return id === "ihs-bottom" ? inverseHs() : hsTop();
  }

  function listTemplates() {
    return [hsTop(), inverseHs()];
  }

  function validateTemplate(tpl) {
    var errors = [];
    if (!tpl || !tpl.candles || tpl.candles.length < 40) errors.push("too few candles");
    var prevT = -Infinity;
    (tpl.candles || []).forEach(function (c, i) {
      if (!(c.time > prevT)) errors.push("time not increasing at " + i);
      prevT = c.time;
      if (!(c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close))) {
        errors.push("invalid OHLC at " + i);
      }
      if (!(c.volume > 0)) errors.push("volume missing at " + i);
    });
    var lv = tpl.levels || {};
    ["ls", "head", "rs", "neckline", "entry", "stop", "liq", "tp1", "tp2", "tp3", "runner"].forEach(function (k) {
      if (typeof lv[k] !== "number") errors.push("missing level " + k);
    });
    var buf = bufferMultiple(lv.entry, lv.stop, lv.liq);
    if (!(buf + 1e-9 >= BUFFER_MIN)) errors.push("buffer " + buf + " < " + BUFFER_MIN);
    if (tpl.side === "short") {
      if (!(lv.head > lv.ls && lv.head > lv.rs)) errors.push("head is not the high");
      if (!(lv.stop > lv.entry && lv.liq > lv.stop)) errors.push("short stop/liq order");
      if (!(lv.tp1 < lv.entry && lv.tp2 < lv.tp1 && lv.tp3 < lv.tp2 && lv.runner < lv.tp3)) {
        errors.push("short TP order");
      }
    } else if (tpl.side === "long") {
      if (!(lv.head < lv.ls && lv.head < lv.rs)) errors.push("head is not the low");
      if (!(lv.stop < lv.entry && lv.liq < lv.stop)) errors.push("long stop/liq order");
      if (!(lv.tp1 > lv.entry && lv.tp2 > lv.tp1 && lv.tp3 > lv.tp2 && lv.runner > lv.tp3)) {
        errors.push("long TP order");
      }
    } else {
      errors.push("unknown side");
    }
    var shareSum = TP_SHARES.tp1 + TP_SHARES.tp2 + TP_SHARES.tp3 + TP_SHARES.runner;
    if (shareSum !== 100) errors.push("TP shares must sum to 100");
    (tpl.markers || []).forEach(function (m) {
      var bar = tpl.candles[m.index];
      if (!bar || bar.time !== m.time) errors.push("marker time mismatch " + m.key);
    });
    return { ok: errors.length === 0, errors: errors, buffer: buf };
  }

  return {
    BUFFER_MIN: BUFFER_MIN,
    TP_SHARES: TP_SHARES,
    getTemplate: getTemplate,
    listTemplates: listTemplates,
    validateTemplate: validateTemplate,
    bufferMultiple: bufferMultiple
  };
});
