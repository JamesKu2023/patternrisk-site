/*
 * PatternRisk CSV Review core — 100% client-side parsing & statistics.
 * No network access. Works in the browser (window.PRReview) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PRReview = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var EPS = 1e-9;

  // ---------- text / CSV ----------
  function decodeBytes(buf) {
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    var txt;
    try { txt = new TextDecoder("utf-8", { fatal: true }).decode(u8); }
    catch (e) {
      try { txt = new TextDecoder("gb18030").decode(u8); }
      catch (e2) { txt = new TextDecoder("utf-8").decode(u8); }
    }
    return txt.replace(/^\uFEFF/, "");
  }

  function detectDelimiter(text) {
    var line = "";
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) { if (lines[i].trim()) { line = lines[i]; break; } }
    var cands = [",", ";", "\t", "|"], best = ",", bestN = -1;
    cands.forEach(function (d) {
      var n = 0, q = false;
      for (var j = 0; j < line.length; j++) {
        var c = line[j];
        if (c === '"') q = !q; else if (!q && c === d) n++;
      }
      if (n > bestN) { bestN = n; best = d; }
    });
    return best;
  }

  function parseCSV(text, delim) {
    text = String(text == null ? "" : text).replace(/^\uFEFF/, "");
    delim = delim || detectDelimiter(text);
    var rows = [], row = [], cur = "", q = false, i = 0;
    while (i < text.length) {
      var c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        cur += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === delim) { row.push(cur); cur = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; i++; continue; }
      cur += c; i++;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ""; }); })
      .map(function (r) { return r.map(function (x) { return String(x).replace(/^\uFEFF/, "").trim(); }); });
  }

  function normHeader(h) {
    return String(h || "").replace(/^\uFEFF/, "").toLowerCase()
      .replace(/[\s_\-\(\)（）\[\]【】:：\.\/\\'"]/g, "");
  }

  // ---------- numbers / time ----------
  function parseNum(v) {
    if (v == null) return null;
    var s = String(v).trim();
    if (!s || s === "--" || s === "-" || s === "—") return null;
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/[,\s]/g, "");
    var m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/i.exec(s);
    if (!m) return null;
    var n = Number(m[1]);
    if (!isFinite(n)) return null;
    return neg ? -Math.abs(n) : n;
  }
  function unitOf(v) {
    var s = String(v == null ? "" : v).trim();
    var m = /[+-]?(?:\d+\.?\d*|\.\d+)\s*([A-Za-z]{2,10})\s*$/.exec(s);
    return m ? m[1].toUpperCase() : "";
  }

  function parseTime(v) {
    if (v == null) return null;
    var s = String(v).trim();
    if (!s) return null;
    if (/^\d{13}$/.test(s)) return Number(s);
    if (/^\d{10}$/.test(s)) return Number(s) * 1000;
    var m = /^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?$/i.exec(s);
    if (m) {
      var off = 0;
      if (m[7] && /^[+-]/.test(m[7])) {
        var o = m[7].replace(":", "");
        off = (o[0] === "-" ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.slice(3, 5)));
      }
      // Exchange exports without zone are UTC (Binance "Date(UTC)", OKX API ts). Naive values are read as UTC.
      return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - off * 60000;
    }
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (m) return Date.UTC(+m[3], +m[1] - 1, +m[2], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    var t = Date.parse(s);
    return isFinite(t) ? t : null;
  }
  function fmtUTC(ts) {
    if (ts == null || !isFinite(ts)) return "";
    var d = new Date(ts), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds());
  }

  // ---------- header aliases ----------
  var ALIASES = {
    time: ["time", "timeutc", "dateutc", "date", "datetime", "tradetime", "filledtime", "filltime", "ctime", "createtime", "createdtime", "ordertime", "updatetime", "utime", "ts", "timestamp", "时间", "日期", "成交时间", "创建时间", "委托时间", "更新时间", "账单时间", "交易时间"],
    symbol: ["symbol", "pair", "market", "contract", "instid", "instrument", "instrumentid", "交易对", "合约", "币对", "产品", "产品名称", "交易品种", "合约名称", "品种", "产品id", "产品名称id"],
    side: ["side", "direction", "tradeside", "orderside", "方向", "买卖方向", "交易方向", "买卖", "委托方向"],
    posSide: ["positionside", "posside", "持仓方向", "仓位方向", "持仓方向side"],
    action: ["action", "tradetype", "交易类型", "开平", "开平仓"],
    pnl: ["realizedprofit", "realizedpnl", "realisedpnl", "realisedprofit", "pnl", "profit", "closedpnl", "profitandloss", "已实现盈亏", "实现盈亏", "收益", "平仓收益", "已实现收益", "盈亏", "平仓盈亏"],
    fee: ["fee", "commission", "tradingfee", "fees", "手续费", "佣金", "交易手续费"],
    feeAsset: ["commissionasset", "feeasset", "feeunit", "feecurrency", "feeccy", "手续费币种", "手续费单位", "佣金币种"],
    funding: ["funding", "fundingfee", "资金费", "资金费用", "资金费率费用"],
    type: ["type", "transactiontype", "billtype", "类型", "流水类型", "账单类型", "业务类型"],
    subType: ["subtype", "billsubtype", "子类型", "账单子类型"],
    amount: ["amount", "balchg", "balancechange", "change", "金额", "数量变动", "余额变动", "变动金额", "发生额"],
    asset: ["asset", "coin", "currency", "ccy", "margincoin", "结算币种", "资产", "币种", "交易币种", "保证金币种"],
    risk: ["risku", "risk", "riskusd", "initialrisk", "风险", "风险金额", "初始风险"],
    tradeId: ["tradeid", "id", "billid", "成交id", "成交编号", "账单id"]
  };
  var FIELDS = Object.keys(ALIASES);

  function autoMap(headers) {
    var norm = headers.map(normHeader), map = {}, used = {};
    FIELDS.forEach(function (f) {
      var al = ALIASES[f];
      for (var a = 0; a < al.length && map[f] == null; a++) {
        for (var h = 0; h < norm.length; h++) {
          if (norm[h] === al[a] && !used[h]) { map[f] = h; used[h] = true; break; }
        }
      }
    });
    return map;
  }

  // ---------- classification helpers ----------
  var STABLE = { USDT: 1, USDC: 1, USD: 1, BUSD: 1, FDUSD: 1, "": 1 };

  function classifyLedgerType(type, subType, amount) {
    var t = String(type || "").toLowerCase().replace(/[\s_\-]/g, "");
    var st = String(subType || "").toLowerCase().replace(/[\s_\-]/g, "");
    var both = t + "|" + st;
    if (/fundingfee|资金费|资金费用/.test(both) || t === "8") return "funding";
    if (/^commission$|手续费|佣金|tradingfee|交易手续费/.test(t) || /^commission$/.test(st)) return "fee";
    if (/realizedpnl|已实现盈亏|实现盈亏|平仓盈亏/.test(both)) return "pnl";
    if (/commissionrebate|referral|transfer|划转|转入|转出|deposit|withdraw|充值|提现|bonus|保险基金|insurance|interest|利息|settlement交割/.test(both) || /^(1|6)$/.test(t)) return "ignore";
    if (t === "2" || t === "trade" || t === "交易" || t === "3" || t === "5" || /liquidation|强平|爆仓|delivery|交割/.test(both)) return "trade";
    return "unknown";
  }

  // Determine the position direction that was closed / traded on this row.
  function inferDirection(side, posSide, action) {
    var ps = String(posSide || "").toLowerCase().trim();
    var sd = String(side || "").toLowerCase().trim();
    var ac = String(action || "").toLowerCase().trim();
    var stxRaw = String(arguments.length > 3 && arguments[3] != null ? arguments[3] : "").toLowerCase().trim();
    var all = sd + " " + ac + " " + stxRaw;
    var stx = String(arguments.length > 3 && arguments[3] != null ? arguments[3] : "").trim();
    if (/^\d+$/.test(stx)) {
      var n = Number(stx);
      if ([3, 5, 100, 101, 104, 105, 112, 113, 125, 208, 274, 276].indexOf(n) >= 0) return "long";
      if ([4, 6, 102, 103, 106, 107, 114, 115, 209, 275, 277].indexOf(n) >= 0) return "short";
    }
    if (/平多|close ?long|开多|open ?long/.test(all)) return "long";
    if (/平空|close ?short|开空|open ?short/.test(all)) return "short";
    if (ps === "long" || ps === "多" || ps === "多仓" || ps === "开多") return "long";
    if (sd === "long" || sd === "多" || sd === "做多" || sd === "l") return "long";
    if (sd === "short" || sd === "空" || sd === "做空" || sd === "sh") return "short";
    if (ps === "short" || ps === "空" || ps === "空仓" || ps === "开空") return "short";
    // One-way mode (BOTH / net): a SELL that realizes PnL closed a long; a BUY closed a short.
    if (sd === "sell" || sd === "卖" || sd === "卖出" || sd === "s") return "long";
    if (sd === "buy" || sd === "买" || sd === "买入" || sd === "b") return "short";
    return "unknown";
  }

  function detectSource(headers, kind) {
    var n = headers.map(normHeader).join("|");
    var raw = headers.join("|");
    var zh = /[\u4e00-\u9fff]/.test(raw);
    if (/instid|产品id|billid|账单|balchg|余额变动/.test(n) || /instid/i.test(raw)) return zh ? "okx_zh" : "okx";
    if (/realizedprofit|已实现盈亏|commissionasset|dateutc|日期utc/.test(n)) return zh ? "binance_zh" : "binance";
    if (kind === "ledger" && /symbol|交易对/.test(n)) return zh ? "binance_zh" : "binance";
    return "generic";
  }

  function normSymbol(sym) {
    var s = String(sym || "").trim().toUpperCase();
    var m = /^([A-Z0-9]+)-([A-Z0-9]+)-SWAP$/.exec(s);
    if (m) return m[1] + m[2];
    m = /^([A-Z0-9]+)-([A-Z0-9]+)-\d{6}$/.exec(s);
    if (m) return m[1] + m[2];
    return s;
  }

  // ---------- file parsing ----------
  function findHeaderRow(rows) {
    var limit = Math.min(rows.length, 10), best = 0, bestScore = -1;
    for (var i = 0; i < limit; i++) {
      var m = autoMap(rows[i]);
      var score = Object.keys(m).length + (rows[i].length > 1 ? 0.5 : 0);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  function inspect(text) {
    var rows = parseCSV(text);
    if (!rows.length) return { ok: false, reason: "empty", headers: [], rows: [] };
    var hi = findHeaderRow(rows);
    var headers = rows[hi];
    var map = autoMap(headers);
    var data = rows.slice(hi + 1);
    var kind = "unknown";
    if (map.type != null && (map.amount != null || map.pnl != null || map.fee != null)) {
      var ledgerHits = 0;
      data.slice(0, 200).forEach(function (r) {
        var c = classifyLedgerType(r[map.type], map.subType != null ? r[map.subType] : "", null);
        if (c !== "unknown") ledgerHits++;
      });
      if (ledgerHits > 0 || map.pnl == null) kind = "ledger";
    }
    if (kind === "unknown" && map.pnl != null) kind = "trades";
    if (kind === "unknown" && map.funding != null) kind = "trades";
    var src = detectSource(headers, kind);
    return { ok: kind !== "unknown", kind: kind, exchange: src.indexOf("okx") === 0 ? "okx" : src.indexOf("binance") === 0 ? "binance" : "generic", headers: headers, map: map, rows: data, preview: data.slice(0, 5), source: detectSource(headers, kind) };
  }

  function cell(r, map, f) { return map[f] != null && map[f] >= 0 ? r[map[f]] : undefined; }

  /*
   * parseFile(text, opts) -> { ok, kind, source, headers, map, trades, ledger, skipped, warnings, nonStableFees }
   * opts.mapping: optional manual { field: columnIndex } overriding auto detection
   * opts.kind: optional manual kind
   */
  function parseFile(text, opts) {
    opts = opts || {};
    var info = inspect(text);
    var out = { ok: false, kind: info.kind, source: info.source, exchange: info.exchange, headers: info.headers, map: info.map || {}, trades: [], ledger: [], skipped: 0, warnings: [], preview: info.preview || [], feeAssets: {} };
    if (!info.headers.length) { out.warnings.push("empty"); return out; }
    if (opts.mapping) Object.keys(opts.mapping).forEach(function (f) { var v = opts.mapping[f]; if (v === "" || v == null || v < 0) delete out.map[f]; else out.map[f] = Number(v); });
    if (opts.kind) out.kind = opts.kind;
    else if (opts.mapping) {
      if (out.map.type != null && out.kind !== "ledger") out.kind = "ledger";
      else if (out.map.pnl != null) out.kind = "trades";
    }
    var map = out.map, rows = info.rows;
    if (out.kind === "unknown") { out.warnings.push("unrecognized"); return out; }

    if (out.kind === "ledger") {
      rows.forEach(function (r, idx) {
        var type = cell(r, map, "type"), sub = cell(r, map, "subType");
        var asset = String(cell(r, map, "asset") || "").toUpperCase().trim();
        var amt = parseNum(cell(r, map, "amount"));
        var pnl = parseNum(cell(r, map, "pnl"));
        var fee = parseNum(cell(r, map, "fee"));
        var cls = classifyLedgerType(type, sub, amt);
        var ts = parseTime(cell(r, map, "time"));
        var sym = normSymbol(cell(r, map, "symbol"));
        if (cls === "ignore") return;
        if (cls === "unknown" && amt == null && pnl == null && fee == null) { out.skipped++; return; }
        if (asset && !STABLE[asset]) { out.feeAssets[asset] = (out.feeAssets[asset] || 0) + 1; if (cls !== "pnl" && cls !== "trade") return; }
        if (cls === "funding" || cls === "fee") {
          if (amt == null) amt = cls === "fee" ? fee : null;
          if (amt == null) { out.skipped++; return; }
          out.ledger.push({ ts: ts, time: fmtUTC(ts), symbol: sym, kind: cls, amount: amt, asset: asset, seq: idx });
          return;
        }
        if (cls === "pnl") {
          if (amt == null) amt = pnl;
          if (amt == null) { out.skipped++; return; }
          out.ledger.push({ ts: ts, time: fmtUTC(ts), symbol: sym, kind: "pnl", amount: amt, asset: asset, side: inferDirection(cell(r, map, "side"), cell(r, map, "posSide"), cell(r, map, "action"), sub), seq: idx });
          return;
        }
        // OKX trade bill: pnl and fee on the same row
        if (cls === "trade" || (cls === "unknown" && (pnl != null || fee != null))) {
          if (pnl == null && fee == null && amt == null) { out.skipped++; return; }
          var dir = inferDirection(cell(r, map, "side"), cell(r, map, "posSide"), cell(r, map, "action"), sub);
          if (fee != null && Math.abs(fee) > EPS) out.ledger.push({ ts: ts, time: fmtUTC(ts), symbol: sym, kind: "fee", amount: fee > 0 && !/^\s*-/.test(String(cell(r, map, "fee"))) ? -fee : fee, asset: asset, seq: idx });
          var p = pnl != null ? pnl : 0;
          if (Math.abs(p) > EPS) out.ledger.push({ ts: ts, time: fmtUTC(ts), symbol: sym, kind: "pnl", amount: p, asset: asset, side: dir, seq: idx });
          return;
        }
        if (cls === "unknown") out.skipped++;
      });
      out.ok = true;
      return out;
    }

    // trade-level file
    if (map.pnl == null && map.funding == null) { out.warnings.push("unrecognized"); return out; }
    var feeVals = [];
    rows.forEach(function (r) { var f = parseNum(cell(r, map, "fee")); if (f != null && Math.abs(f) > EPS) feeVals.push(f); });
    var feeAllPositive = feeVals.length > 0 && feeVals.every(function (f) { return f > 0; });
    rows.forEach(function (r, idx) {
      var pnl = map.pnl != null ? parseNum(cell(r, map, "pnl")) : 0;
      var feeRaw = cell(r, map, "fee");
      var fee = parseNum(feeRaw);
      var fund = parseNum(cell(r, map, "funding"));
      var risk = parseNum(cell(r, map, "risk"));
      var ts = parseTime(cell(r, map, "time"));
      var sym = normSymbol(cell(r, map, "symbol"));
      if (pnl == null && fee == null && fund == null) { out.skipped++; return; }
      var feeCash = 0;
      if (fee != null) feeCash = feeAllPositive ? -Math.abs(fee) : fee;
      var feeAsset = String(cell(r, map, "feeAsset") || unitOf(feeRaw) || "").toUpperCase();
      if (feeAsset && !STABLE[feeAsset] && feeCash !== 0) { out.feeAssets[feeAsset] = (out.feeAssets[feeAsset] || 0) + 1; feeCash = 0; }
      var side = inferDirection(cell(r, map, "side"), cell(r, map, "posSide"), cell(r, map, "action"));
      out.trades.push({
        ts: ts, time: fmtUTC(ts) || String(cell(r, map, "time") || ""), symbol: sym || "—", side: side,
        pnl: pnl || 0, isClose: pnl != null && Math.abs(pnl) > EPS,
        fee: feeCash, funding: fund || 0, risk: risk != null && risk > 0 ? risk : null, seq: idx, src: "trades"
      });
    });
    out.ok = true;
    out.feeSignFlipped = feeAllPositive;
    return out;
  }

  // Merge several parsed files into one normalized event list.
  function mergeFiles(files) {
    var tradeFiles = files.filter(function (f) { return f.ok && f.kind === "trades"; });
    var ledgerFiles = files.filter(function (f) { return f.ok && f.kind === "ledger"; });
    var events = [], notes = [];
    var ledgerHasPnl = ledgerFiles.some(function (f) { return f.ledger.some(function (e) { return e.kind === "pnl"; }); });
    function sameExTrades(f) { return tradeFiles.filter(function (t) { return t.exchange === f.exchange || t.exchange === "generic" || f.exchange === "generic"; }); }
    var useLedgerPnlFor = function (f) { return sameExTrades(f).length === 0; };
    var useLedgerPnl = ledgerFiles.some(useLedgerPnlFor) && ledgerHasPnl;
    var tradeHasFees = tradeFiles.some(function (f) { return f.trades.some(function (t) { return Math.abs(t.fee) > EPS; }); });
    var tradeHasFunding = tradeFiles.some(function (f) { return f.trades.some(function (t) { return Math.abs(t.funding) > EPS; }); });

    tradeFiles.forEach(function (f) { f.trades.forEach(function (t) { events.push(Object.assign({}, t)); }); });
    ledgerFiles.forEach(function (f) {
      f.ledger.forEach(function (e) {
        if (e.kind === "pnl") {
          if (!useLedgerPnlFor(f)) return;
          events.push({ ts: e.ts, time: e.time, symbol: e.symbol || "—", side: e.side || "unknown", pnl: e.amount, isClose: true, fee: 0, funding: 0, risk: null, seq: e.seq, src: "ledger" });
        } else if (e.kind === "fee") {
          var st = sameExTrades(f);
          if (st.length && st.some(function (t) { return t.trades.some(function (x) { return Math.abs(x.fee) > EPS; }); })) return;
          events.push({ ts: e.ts, time: e.time, symbol: e.symbol || "—", side: "unknown", pnl: 0, isClose: false, fee: e.amount, funding: 0, risk: null, seq: e.seq, src: "ledger" });
        } else if (e.kind === "funding") {
          var stf = sameExTrades(f);
          if (stf.length && stf.some(function (t) { return t.trades.some(function (x) { return Math.abs(x.funding) > EPS; }); })) return;
          events.push({ ts: e.ts, time: e.time, symbol: e.symbol || "—", side: "unknown", pnl: 0, isClose: false, fee: 0, funding: e.amount, risk: null, seq: e.seq, src: "ledger" });
        }
      });
    });
    if (ledgerHasPnl && ledgerFiles.some(function (f) { return !useLedgerPnlFor(f); })) notes.push("ledger_pnl_ignored");
    if (tradeHasFees && ledgerFiles.some(function (f) { return sameExTrades(f).length && f.ledger.some(function (e) { return e.kind === "fee"; }); })) notes.push("ledger_fee_ignored");
    events.forEach(function (e, i) { e.ord = i; });
    events.sort(function (a, b) {
      if (a.ts != null && b.ts != null && a.ts !== b.ts) return a.ts - b.ts;
      if (a.ts == null && b.ts != null) return 1;
      if (a.ts != null && b.ts == null) return -1;
      return a.ord - b.ord;
    });
    return { events: events, notes: notes };
  }

  // ---------- statistics ----------
  function maxStreak(flags, want) {
    var best = 0, cur = 0;
    flags.forEach(function (f) { if (f === want) { cur++; if (cur > best) best = cur; } else cur = 0; });
    return best;
  }

  function computeStats(events, opts) {
    opts = opts || {};
    var oneR = opts.oneR != null && isFinite(opts.oneR) && opts.oneR > 0 ? opts.oneR : null;
    var closes = events.filter(function (e) { return e.isClose; });
    var gross = 0, fees = 0, funding = 0, gp = 0, gl = 0, wins = 0, losses = 0, flats = 0;
    var maxWin = null, maxLoss = null;
    events.forEach(function (e) { gross += e.pnl; fees += e.fee; funding += e.funding; });
    var flags = [];
    closes.forEach(function (c) {
      if (c.pnl > EPS) { wins++; gp += c.pnl; flags.push("W"); }
      else if (c.pnl < -EPS) { losses++; gl += c.pnl; flags.push("L"); }
      else { flats++; flags.push("F"); }
      if (maxWin == null || c.pnl > maxWin) maxWin = c.pnl;
      if (maxLoss == null || c.pnl < maxLoss) maxLoss = c.pnl;
    });
    var net = gross + fees + funding;
    var decided = wins + losses;
    // Equity curves (start at 0). Gross: cumulative realized PnL. Net: after fees & funding of every row.
    var curve = [{ i: 0, ts: events.length ? events[0].ts : null, gross: 0, net: 0 }];
    var cg = 0, cn = 0, peak = 0, maxDD = 0, peakG = 0, maxDDG = 0;
    events.forEach(function (e, i) {
      cg += e.pnl; cn += e.pnl + e.fee + e.funding;
      curve.push({ i: i + 1, ts: e.ts, gross: cg, net: cn });
      if (cn > peak) peak = cn;
      if (peak - cn > maxDD) maxDD = peak - cn;
      if (cg > peakG) peakG = cg;
      if (peakG - cg > maxDDG) maxDDG = peakG - cg;
    });
    var feeDrag = -(fees + funding);
    var s = {
      trades: closes.length, wins: wins, losses: losses, breakeven: flats,
      winRate: decided ? wins / decided : null,
      gross: gross, grossProfit: gp, grossLoss: gl,
      fees: fees, funding: funding, costTotal: fees + funding, feeDrag: feeDrag,
      feeShareOfGrossProfit: gp > EPS ? feeDrag / gp : null,
      net: net,
      profitFactor: gl < -EPS ? gp / -gl : (gp > EPS ? Infinity : null),
      avgWin: wins ? gp / wins : null, avgLoss: losses ? gl / losses : null,
      payoffRatio: wins && losses ? (gp / wins) / (-gl / losses) : null,
      maxWin: maxWin, maxLoss: maxLoss,
      maxWinStreak: maxStreak(flags, "W"), maxLossStreak: maxStreak(flags, "L"),
      maxDrawdown: maxDD, maxDrawdownGross: maxDDG,
      expectancy: closes.length ? net / closes.length : null,
      curve: curve, oneR: oneR
    };
    if (oneR) {
      var rs = closes.map(function (c) {
        var r = c.risk || oneR;
        return (c.pnl + c.fee + c.funding) / r;
      });
      // Costs that sit on non-closing rows (opening fees, funding) are spread into total R via net.
      s.totalR = net / oneR;
      s.expectancyR = closes.length ? (net / closes.length) / oneR : null;
      s.avgTradeR = rs.length ? rs.reduce(function (a, b) { return a + b; }, 0) / rs.length : null;
      s.bestR = rs.length ? Math.max.apply(null, rs) : null;
      s.worstR = rs.length ? Math.min.apply(null, rs) : null;
      s.maxDrawdownR = maxDD / oneR;
    }
    // By symbol
    var bySym = {};
    function symRec(k) { if (!bySym[k]) bySym[k] = { symbol: k, trades: 0, wins: 0, losses: 0, gross: 0, fees: 0, funding: 0, net: 0 }; return bySym[k]; }
    events.forEach(function (e) {
      var rec = symRec(e.symbol || "—");
      rec.gross += e.pnl; rec.fees += e.fee; rec.funding += e.funding;
      if (e.isClose) { rec.trades++; if (e.pnl > EPS) rec.wins++; else if (e.pnl < -EPS) rec.losses++; }
    });
    s.bySymbol = Object.keys(bySym).map(function (k) {
      var r = bySym[k]; r.net = r.gross + r.fees + r.funding;
      r.winRate = (r.wins + r.losses) ? r.wins / (r.wins + r.losses) : null;
      return r;
    }).filter(function (r) { return r.trades > 0 || Math.abs(r.gross) > EPS || Math.abs(r.fees + r.funding) > EPS; });

    // By direction (closed trades; fees on the closing rows)
    var byDir = { long: { side: "long", trades: 0, wins: 0, losses: 0, gross: 0, fees: 0, net: 0 }, short: { side: "short", trades: 0, wins: 0, losses: 0, gross: 0, fees: 0, net: 0 }, unknown: { side: "unknown", trades: 0, wins: 0, losses: 0, gross: 0, fees: 0, net: 0 } };
    closes.forEach(function (c) {
      var d = byDir[c.side] || byDir.unknown;
      d.trades++; if (c.pnl > EPS) d.wins++; else if (c.pnl < -EPS) d.losses++;
      d.gross += c.pnl; d.fees += c.fee + c.funding;
    });
    s.bySide = ["long", "short", "unknown"].map(function (k) {
      var d = byDir[k]; d.net = d.gross + d.fees; d.winRate = (d.wins + d.losses) ? d.wins / (d.wins + d.losses) : null; return d;
    }).filter(function (d) { return d.trades > 0; });

    var tsList = events.filter(function (e) { return e.ts != null; }).map(function (e) { return e.ts; });
    s.from = tsList.length ? Math.min.apply(null, tsList) : null;
    s.to = tsList.length ? Math.max.apply(null, tsList) : null;
    s.rows = events.length;
    return s;
  }

  // ---------- exports ----------
  function csvEscape(v) {
    var s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function round(n, d) { if (n == null || !isFinite(n)) return ""; var p = Math.pow(10, d == null ? 8 : d); return String(Math.round(n * p) / p); }

  function cleanedCSV(events, oneR) {
    var head = ["time_utc", "symbol", "position_side", "is_close", "realized_pnl", "fee", "funding", "net"];
    if (oneR) head.push("risk_u", "r_multiple_net");
    var cg = 0, cn = 0;
    head.push("cum_gross", "cum_net");
    var lines = [head.join(",")];
    events.forEach(function (e) {
      cg += e.pnl; cn += e.pnl + e.fee + e.funding;
      var row = [e.time || fmtUTC(e.ts), e.symbol, e.isClose ? e.side : "", e.isClose ? 1 : 0, round(e.pnl), round(e.fee), round(e.funding), round(e.pnl + e.fee + e.funding)];
      if (oneR) { var r = e.risk || oneR; row.push(round(r), e.isClose ? round((e.pnl + e.fee + e.funding) / r, 4) : ""); }
      row.push(round(cg), round(cn));
      lines.push(row.map(csvEscape).join(","));
    });
    return "\uFEFF" + lines.join("\n") + "\n";
  }

  function f2(n, d) {
    if (n == null) return "—";
    if (n === Infinity) return "∞";
    if (!isFinite(n)) return "—";
    return n.toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
  }
  function pct(n) { return n == null ? "—" : (n * 100).toFixed(1) + "%"; }
  function signed(n) { if (n == null || !isFinite(n)) return f2(n); return (n > 0 ? "+" : "") + f2(n); }

  var MD = {
    en: {
      title: "# PatternRisk Trade Review Report", sample: "> ⚠️ **Sample dataset** — illustrative figures, not a real account.",
      src: "Sources", period: "Period (UTC)", generated: "Generated",
      kpi: "## Key metrics", metric: "Metric", value: "Value",
      trades: "Closed trades", winRate: "Win rate (wins / decided)", gross: "Gross realized PnL", costs: "Fees + funding (cash flow)", drag: "Fee & funding drag / gross profit",
      net: "Net PnL", pf: "Profit factor", avgWin: "Average win", avgLoss: "Average loss", payoff: "Payoff ratio (avg win / avg loss)",
      maxWin: "Largest win", maxLoss: "Largest loss", streakW: "Max consecutive wins", streakL: "Max consecutive losses", mdd: "Max drawdown (net equity, est.)", exp: "Expectancy per trade (net)",
      rTitle: "## R-multiple view", oneR: "1R baseline", totalR: "Total R (net)", expR: "Expectancy (R)", ddR: "Max drawdown (R)",
      sym: "## By symbol", side: "## Long vs short", sSymbol: "Symbol", sTrades: "Trades", sWin: "Win rate", sGross: "Gross PnL", sFees: "Fees + funding", sNet: "Net PnL", sSide: "Side",
      long: "Long", short: "Short", unknown: "Unknown",
      foot: "_Generated locally in the browser by PatternRisk CSV Review (https://patternrisk.xyz/review/). Research software · not investment advice._",
      wl: "W / L / BE"
    },
    zh: {
      title: "# PatternRisk 交易复盘简报", sample: "> ⚠️ **示例数据** —— 仅作演示，非真实账户。",
      src: "数据来源", period: "时间范围（UTC）", generated: "生成时间",
      kpi: "## 核心指标", metric: "指标", value: "数值",
      trades: "总平仓笔数", winRate: "胜率（盈利笔数 / 已分胜负笔数）", gross: "总毛盈亏（已实现）", costs: "手续费 + 资金费（现金流）", drag: "费用损耗 / 毛盈利",
      net: "净盈亏", pf: "盈亏比（Profit Factor）", avgWin: "平均盈利", avgLoss: "平均亏损", payoff: "平均盈亏比（平均盈利 / 平均亏损）",
      maxWin: "最大单笔盈利", maxLoss: "最大单笔亏损", streakW: "最大连胜", streakL: "最大连亏", mdd: "估算最大回撤（净值为准）", exp: "单笔期望（净值）",
      rTitle: "## R 倍数视角", oneR: "1R 基准", totalR: "总 R 收益（净值）", expR: "期望值（R）", ddR: "最大回撤（R）",
      sym: "## 按币种拆解", side: "## 多空方向拆解", sSymbol: "币种", sTrades: "笔数", sWin: "胜率", sGross: "毛盈亏", sFees: "手续费 + 资金费", sNet: "净盈亏", sSide: "方向",
      long: "多", short: "空", unknown: "未知",
      foot: "_由 PatternRisk CSV 复盘工作台（https://patternrisk.xyz/review/）在浏览器本地生成。研究软件 · 非投资建议。_",
      wl: "盈 / 亏 / 平"
    }
  };

  function markdownReport(s, meta) {
    meta = meta || {};
    var L = MD[meta.lang === "zh" ? "zh" : "en"];
    var out = [L.title, ""];
    if (meta.sample) out.push(L.sample, "");
    if (meta.sources && meta.sources.length) out.push("- " + L.src + ": " + meta.sources.join(", "));
    if (s.from != null) out.push("- " + L.period + ": " + fmtUTC(s.from) + " → " + fmtUTC(s.to));
    out.push("- " + L.generated + ": " + (meta.generated || new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC"), "");
    out.push(L.kpi, "", "| " + L.metric + " | " + L.value + " |", "|---|---:|");
    var rows = [
      [L.trades, String(s.trades) + " (" + L.wl + ": " + s.wins + " / " + s.losses + " / " + s.breakeven + ")"],
      [L.winRate, pct(s.winRate)],
      [L.gross, signed(s.gross)],
      [L.costs, signed(s.costTotal) + " (" + f2(s.fees) + " / " + f2(s.funding) + ")"],
      [L.drag, pct(s.feeShareOfGrossProfit)],
      [L.net, signed(s.net)],
      [L.pf, f2(s.profitFactor)],
      [L.avgWin, signed(s.avgWin)],
      [L.avgLoss, signed(s.avgLoss)],
      [L.payoff, f2(s.payoffRatio)],
      [L.maxWin, signed(s.maxWin)],
      [L.maxLoss, signed(s.maxLoss)],
      [L.streakW, String(s.maxWinStreak)],
      [L.streakL, String(s.maxLossStreak)],
      [L.mdd, f2(s.maxDrawdown)],
      [L.exp, signed(s.expectancy)]
    ];
    rows.forEach(function (r) { out.push("| " + r[0] + " | " + r[1] + " |"); });
    if (s.oneR) {
      out.push("", L.rTitle, "", "| " + L.metric + " | " + L.value + " |", "|---|---:|");
      out.push("| " + L.oneR + " | " + f2(s.oneR) + " U |");
      out.push("| " + L.totalR + " | " + signed(s.totalR) + " R |");
      out.push("| " + L.expR + " | " + signed(s.expectancyR) + " R |");
      out.push("| " + L.ddR + " | " + f2(s.maxDrawdownR) + " R |");
    }
    out.push("", L.sym, "", "| " + L.sSymbol + " | " + L.sTrades + " | " + L.sWin + " | " + L.sGross + " | " + L.sFees + " | " + L.sNet + " |", "|---|---:|---:|---:|---:|---:|");
    s.bySymbol.slice().sort(function (a, b) { return b.net - a.net; }).forEach(function (r) {
      out.push("| " + r.symbol + " | " + r.trades + " | " + pct(r.winRate) + " | " + signed(r.gross) + " | " + signed(r.fees + r.funding) + " | " + signed(r.net) + " |");
    });
    out.push("", L.side, "", "| " + L.sSide + " | " + L.sTrades + " | " + L.sWin + " | " + L.sGross + " | " + L.sFees + " | " + L.sNet + " |", "|---|---:|---:|---:|---:|---:|");
    s.bySide.forEach(function (r) {
      out.push("| " + L[r.side] + " | " + r.trades + " | " + pct(r.winRate) + " | " + signed(r.gross) + " | " + signed(r.fees) + " | " + signed(r.net) + " |");
    });
    out.push("", L.foot, "");
    return out.join("\n");
  }

  // ---------- sample dataset (illustrative, deterministic) ----------
  function sampleFiles() {
    // Sample A: Binance USDⓈ-M Futures Trade History (English headers)
    var bn = ["Uid,Time(UTC),Symbol,Side,Position Side,Price,Quantity,Amount,Fee,Commission Asset,Realized Profit,Buyer,Maker,Trade ID,Order ID"];
    var okx = ["id,订单id,账单类型,账单子类型,时间,余额变动,收益,手续费,币种,产品类型,产品id"];
    var seed = 20261224;
    function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    var syms = [["BTCUSDT", 95000, "BTC-USDT-SWAP"], ["ETHUSDT", 3400, "ETH-USDT-SWAP"], ["SOLUSDT", 190, "SOL-USDT-SWAP"], ["ENAUSDT", 0.62, "ENA-USDT-SWAP"], ["DOGEUSDT", 0.31, "DOGE-USDT-SWAP"]];
    var t0 = Date.UTC(2026, 10, 2, 1, 15, 0), tid = 5000001, oid = 9000001, bid = 7000001;
    var k = 0;
    for (var i = 0; i < 36; i++) {
      var sIdx = Math.floor(rnd() * syms.length), S = syms[sIdx];
      var long = rnd() > 0.45;
      var notional = 400 + rnd() * 1600;
      var qty = notional / S[1];
      var win = rnd() < 0.5;
      var move = (win ? 1 : -1) * (0.004 + rnd() * 0.03);
      var pnl = notional * move;
      var feeRate = 0.0005;
      var openFee = notional * feeRate, closeFee = notional * (1 + move) * feeRate;
      var tOpen = t0 + k * 7.3 * 3600000, tClose = tOpen + (1 + rnd() * 20) * 3600000;
      k++;
      var px = function (x) { return x >= 100 ? x.toFixed(2) : x.toFixed(5); };
      if (i % 3 !== 2) {
        // Binance hedge-mode style rows
        var ps = long ? "LONG" : "SHORT";
        bn.push(["10000001", fmtUTC(tOpen), S[0], long ? "BUY" : "SELL", ps, px(S[1]), qty.toFixed(3), notional.toFixed(4), openFee.toFixed(8), "USDT", "0.00000000", "true", "false", tid++, oid++].join(","));
        if (i % 5 === 0) {
          // partial take profit then final close
          var p1 = pnl * 0.5;
          bn.push(["10000001", fmtUTC(tClose - 1800000), S[0], long ? "SELL" : "BUY", ps, px(S[1] * (1 + (long ? move : -move))), (qty / 2).toFixed(3), (notional / 2).toFixed(4), (closeFee / 2).toFixed(8), "USDT", p1.toFixed(8), "false", "true", tid++, oid++].join(","));
          bn.push(["10000001", fmtUTC(tClose), S[0], long ? "SELL" : "BUY", ps, px(S[1] * (1 + (long ? move : -move))), (qty / 2).toFixed(3), (notional / 2).toFixed(4), (closeFee / 2).toFixed(8), "USDT", (pnl - p1).toFixed(8), "false", "true", tid++, oid++].join(","));
        } else {
          bn.push(["10000001", fmtUTC(tClose), S[0], long ? "SELL" : "BUY", ps, px(S[1] * (1 + (long ? move : -move))), qty.toFixed(3), (notional * (1 + move)).toFixed(4), closeFee.toFixed(8), "USDT", pnl.toFixed(8), "false", "true", tid++, oid++].join(","));
        }
      } else {
        // OKX bills (Chinese headers): subType 3/4 open long/short, 5/6 close long/short
        var ms = function (t) { return fmtUTC(t); };
        okx.push([bid, oid, "交易", long ? "3" : "4", ms(tOpen), (-openFee).toFixed(8), "0", (-openFee).toFixed(8), "USDT", "SWAP", S[2]].map(function (x) { return x; }).join(","));
        okx.push([bid + 1, oid + 1, "交易", long ? "5" : "6", ms(tClose), (pnl - closeFee).toFixed(8), pnl.toFixed(8), (-closeFee).toFixed(8), "USDT", "SWAP", S[2]].join(","));
        bid += 2;
      }
      if (i % 4 === 1) {
        var f = (rnd() - 0.6) * notional * 0.0003;
        okx.push([bid++, "", "资金费", "173", fmtUTC(tClose - 600000), f.toFixed(8), "0", "0", "USDT", "SWAP", S[2]].join(","));
      }
    }
    return [
      { name: "sample_binance_futures_trade_history.csv", text: bn.join("\n") + "\n" },
      { name: "sample_okx_bills_zh.csv", text: okx.join("\n") + "\n" }
    ];
  }

  return {
    decodeBytes: decodeBytes, parseCSV: parseCSV, detectDelimiter: detectDelimiter, normHeader: normHeader,
    parseNum: parseNum, parseTime: parseTime, fmtUTC: fmtUTC, autoMap: autoMap, inspect: inspect,
    parseFile: parseFile, mergeFiles: mergeFiles, computeStats: computeStats,
    cleanedCSV: cleanedCSV, markdownReport: markdownReport, sampleFiles: sampleFiles,
    inferDirection: inferDirection, classifyLedgerType: classifyLedgerType, FIELDS: FIELDS
  };
});
