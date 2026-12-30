/*
 * PatternRisk Fibonacci & rolling-compound core — 100% client-side math.
 * No network access. Works in the browser (window.PRFib) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PRFib = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var RETRACE_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786];
  var EXT_RATIOS = [1.0, 1.272, 1.618, 2.0, 2.618];
  var GOLDEN_LO = 0.382;
  var GOLDEN_HI = 0.5;
  var ATR_MULT = 1.5;
  var BUF_MIN = 1.25;
  var EPS = 1e-12;

  function isNum(n) {
    return typeof n === "number" && isFinite(n);
  }

  function liqPrice(dir, entry, lev, mmr) {
    return dir === "long"
      ? entry * (1 - 1 / lev) / (1 - mmr)
      : entry * (1 + 1 / lev) / (1 + mmr);
  }

  function inferDirFromStop(entry, stop) {
    if (!isNum(entry) || !isNum(stop) || entry === stop) return null;
    return stop < entry ? "long" : "short";
  }

  function stopFromDistance(dir, entry, distPct) {
    var d = distPct / 100;
    return dir === "long" ? entry * (1 - d) : entry * (1 + d);
  }

  function retracePrice(a, b, ratio) {
    return b + ratio * (a - b);
  }

  function extensionPrice(a, b, c, ratio) {
    return c + ratio * (b - a);
  }

  /**
   * Head-and-shoulders neckline-breakdown Fibonacci retracement + 3-point extension.
   * dir: "short" (H&S top) or "long" (inverse H&S)
   * a: neckline breakdown, b: swing extreme, c: optional retracement, atr: optional
   */
  function fibSetup(opts) {
    var dir = opts && opts.dir === "long" ? "long" : "short";
    var a = opts && opts.a;
    var b = opts && opts.b;
    var c = opts && opts.c;
    var atr = opts && opts.atr;
    var errors = [];

    if (!isNum(a) || !isNum(b)) errors.push("ab");
    else {
      if (!(a > 0) || !(b > 0)) errors.push("price");
      if (dir === "short" && !(b < a)) errors.push("shortAB");
      if (dir === "long" && !(b > a)) errors.push("longAB");
    }
    if (c != null) {
      if (!isNum(c) || !(c > 0)) errors.push("c");
      else if (isNum(a) && isNum(b)) {
        if (dir === "short" && !(c > b)) errors.push("shortC");
        if (dir === "long" && !(c < b)) errors.push("longC");
      }
    }
    if (atr != null) {
      if (!isNum(atr) || !(atr > 0)) errors.push("atr");
    }
    if (errors.length) return { ok: false, errors: errors, dir: dir };

    var range = Math.abs(b - a);
    var retracements = RETRACE_RATIOS.map(function (r) {
      return {
        ratio: r,
        price: retracePrice(a, b, r),
        golden: r + EPS >= GOLDEN_LO && r - EPS <= GOLDEN_HI
      };
    });
    var goldenLo = retracePrice(a, b, GOLDEN_LO);
    var goldenHi = retracePrice(a, b, GOLDEN_HI);
    var split40 = goldenLo;
    var split60 = goldenHi;
    var atrCheck = null;
    if (atr != null) {
      atrCheck = {
        atr: atr,
        threshold: ATR_MULT * atr,
        range: range,
        pass: range + EPS >= ATR_MULT * atr
      };
    }
    var extensions = null;
    if (c != null) {
      extensions = EXT_RATIOS.map(function (r) {
        return {
          ratio: r,
          price: extensionPrice(a, b, c, r),
          tp1: Math.abs(r - 1) < EPS
        };
      });
    }
    var cOutside = false;
    if (c != null) {
      var lo = Math.min(a, b), hi = Math.max(a, b);
      cOutside = c < lo - EPS || c > hi + EPS;
    }

    return {
      ok: true,
      dir: dir,
      a: a,
      b: b,
      c: c == null ? null : c,
      range: range,
      retracements: retracements,
      golden: { loRatio: GOLDEN_LO, hiRatio: GOLDEN_HI, lo: goldenLo, hi: goldenHi },
      split: { p40: split40, p60: split60, share40: 0.4, share60: 0.6 },
      atrCheck: atrCheck,
      extensions: extensions,
      cOutside: cOutside
    };
  }

  /**
   * Small-account rolling compound with isolated liquidation buffer.
   * Profit at target R is added to equity; next stage risks riskPct of the new equity.
   */
  function rollingPlan(opts) {
    var capital = opts && opts.capital;
    var riskPct = opts && opts.riskPct;
    var leverage = opts && opts.leverage;
    var entry = opts && opts.entry;
    var stop = opts && opts.stop;
    var stopDistPct = opts && opts.stopDistPct;
    var targetR = opts && opts.targetR;
    var stages = opts && opts.stages;
    var mmrPct = opts && opts.mmrPct;
    var dir = opts && opts.dir;
    var errors = [];

    if (!isNum(capital) || !(capital > 0)) errors.push("capital");
    if (!isNum(riskPct) || !(riskPct > 0) || riskPct > 100) errors.push("riskPct");
    if (!isNum(leverage) || leverage < 1) errors.push("leverage");
    if (!isNum(entry) || !(entry > 0)) errors.push("entry");
    if (!isNum(targetR) || !(targetR > 0)) errors.push("targetR");
    if (!isNum(stages) || stages !== Math.floor(stages) || stages < 1 || stages > 6) errors.push("stages");
    if (!isNum(mmrPct) || mmrPct < 0 || mmrPct >= 100) errors.push("mmr");

    var stopPrice = null;
    if (isNum(stop) && stop > 0) stopPrice = stop;
    else if (isNum(stopDistPct) && stopDistPct > 0 && isNum(entry) && entry > 0) {
      if (dir !== "long" && dir !== "short") errors.push("dir");
      else stopPrice = stopFromDistance(dir, entry, stopDistPct);
    } else {
      errors.push("stop");
    }

    if (stopPrice != null && isNum(entry) && entry > 0) {
      var inferred = inferDirFromStop(entry, stopPrice);
      if (!inferred) errors.push("stopEq");
      else if (dir === "long" || dir === "short") {
        if (dir !== inferred) errors.push(dir === "long" ? "longStop" : "shortStop");
      } else {
        dir = inferred;
      }
    }

    if (errors.length) return { ok: false, errors: errors };

    var mmr = mmrPct / 100;
    var stopDist = Math.abs(entry - stopPrice);
    var liq = liqPrice(dir, entry, leverage, mmr);
    if (dir === "long" && liq < 0) liq = 0;
    var liqDist = Math.abs(entry - liq);
    var beyond = dir === "long" ? liq < stopPrice : liq > stopPrice;
    var buffer = stopDist > 0 ? liqDist / stopDist : 0;
    var bufferPass = beyond && buffer + EPS >= BUF_MIN;

    var rows = [];
    var equity = capital;
    var marginShortfall = false;
    for (var i = 1; i <= stages; i++) {
      var start = equity;
      var riskUsdt = start * riskPct / 100;
      var qty = riskUsdt / stopDist;
      var notional = qty * entry;
      var margin = notional / leverage;
      var profit = riskUsdt * targetR;
      var end = start + profit;
      if (margin > start + 1e-9) marginShortfall = true;
      rows.push({
        stage: i,
        startEquity: start,
        riskUsdt: riskUsdt,
        qty: qty,
        notional: notional,
        margin: margin,
        profit: profit,
        endEquity: end
      });
      equity = end;
    }

    return {
      ok: true,
      dir: dir,
      capital: capital,
      riskPct: riskPct,
      leverage: leverage,
      entry: entry,
      stop: stopPrice,
      stopDist: stopDist,
      stopDistPct: stopDist / entry * 100,
      targetR: targetR,
      stages: stages,
      mmrPct: mmrPct,
      rows: rows,
      finalEquity: equity,
      liq: liq,
      liqDist: liqDist,
      buffer: buffer,
      bufferPass: bufferPass,
      stopBeyondLiq: beyond,
      marginShortfall: marginShortfall,
      bufMin: BUF_MIN
    };
  }

  return {
    RETRACE_RATIOS: RETRACE_RATIOS,
    EXT_RATIOS: EXT_RATIOS,
    GOLDEN_LO: GOLDEN_LO,
    GOLDEN_HI: GOLDEN_HI,
    ATR_MULT: ATR_MULT,
    BUF_MIN: BUF_MIN,
    liqPrice: liqPrice,
    inferDirFromStop: inferDirFromStop,
    stopFromDistance: stopFromDistance,
    retracePrice: retracePrice,
    extensionPrice: extensionPrice,
    fibSetup: fibSetup,
    rollingPlan: rollingPlan
  };
});
