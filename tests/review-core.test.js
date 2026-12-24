// Unit tests for review/review-core.js — run: node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../review/review-core.js");

const approx = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + " != " + b);

function statsOf(texts, opts) {
  const parsed = texts.map((t) => R.parseFile(t));
  parsed.forEach((p) => assert.ok(p.ok, "file should parse: " + JSON.stringify(p.warnings)));
  const m = R.mergeFiles(parsed);
  return { parsed, merged: m, s: R.computeStats(m.events, opts || {}), events: m.events };
}

// ---------- Binance USDⓈ-M Futures Trade History (English) ----------
const BINANCE_TRADES = [
  "Uid,Time(UTC),Symbol,Side,Position Side,Price,Quantity,Amount,Fee,Commission Asset,Realized Profit,Buyer,Maker,Trade ID,Order ID",
  "1,2026-12-01 10:00:00,BTCUSDT,BUY,LONG,90000,0.01,900,0.45000000,USDT,0,true,false,11,21",
  "1,2026-12-01 12:00:00,BTCUSDT,SELL,LONG,91000,0.01,910,0.45500000,USDT,10,false,true,12,22",
  "1,2026-12-02 10:00:00,ETHUSDT,SELL,SHORT,3000,1,3000,1.50000000,USDT,0,false,false,13,23",
  "1,2026-12-02 15:00:00,ETHUSDT,BUY,SHORT,3020,1,3020,1.51000000,USDT,-20,true,true,14,24",
  "1,2026-12-03 10:00:00,SOLUSDT,BUY,BOTH,200,10,2000,1.00000000,USDT,0,true,false,15,25",
  "1,2026-12-03 11:00:00,SOLUSDT,SELL,BOTH,201,10,2010,1.00500000,USDT,10,false,true,16,26",
  "1,2026-12-03 12:00:00,SOLUSDT,SELL,BOTH,201,10,2010,1.00500000,USDT,0,false,true,17,27",
  "1,2026-12-03 13:00:00,SOLUSDT,BUY,BOTH,201.5,10,2015,1.00750000,USDT,-5,true,true,18,28"
].join("\n");

test("Binance English trade history: closes, fees, direction", () => {
  const p = R.parseFile(BINANCE_TRADES);
  assert.equal(p.ok, true);
  assert.equal(p.kind, "trades");
  assert.equal(p.exchange, "binance");
  const { s } = statsOf([BINANCE_TRADES]);
  assert.equal(s.trades, 4);
  assert.equal(s.wins, 2);
  assert.equal(s.losses, 2);
  approx(s.winRate, 0.5);
  approx(s.gross, -5);
  approx(s.fees, -7.9325); // positive fee column = cost
  approx(s.net, -12.9325);
  approx(s.grossProfit, 20);
  approx(s.grossLoss, -25);
  approx(s.profitFactor, 20 / 25);
  approx(s.avgWin, 10);
  approx(s.avgLoss, -12.5);
  approx(s.maxWin, 10);
  approx(s.maxLoss, -20);
  const side = Object.fromEntries(s.bySide.map((d) => [d.side, d]));
  assert.equal(side.long.trades, 2); // BTC LONG close + one-way SELL close
  assert.equal(side.short.trades, 2); // ETH SHORT close + one-way BUY close
  assert.deepEqual(s.bySymbol.map((r) => r.symbol).sort(), ["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
});

test("Binance trade history: drawdown matches independent computation", () => {
  const { s, events } = statsOf([BINANCE_TRADES]);
  assert.equal(s.maxWinStreak, 1);
  assert.equal(s.maxLossStreak, 1);
  let eq = 0, peak = 0, dd = 0;
  events.forEach((e) => { eq += e.pnl + e.fee + e.funding; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); });
  approx(s.maxDrawdown, dd);
  assert.ok(s.maxDrawdown > 20);
});

// ---------- Binance Transaction History (ledger) with funding ----------
const BINANCE_LEDGER = [
  "Date(UTC),type,Amount,Asset,Symbol,Transaction ID",
  "2026-12-01 10:00:00,COMMISSION,-0.45000000,USDT,BTCUSDT,1",
  "2026-12-01 12:00:00,REALIZED_PNL,10,USDT,BTCUSDT,2",
  "2026-12-01 12:00:00,COMMISSION,-0.45500000,USDT,BTCUSDT,3",
  "2026-12-01 16:00:00,FUNDING_FEE,-0.12000000,USDT,BTCUSDT,4",
  "2026-12-02 00:00:00,FUNDING_FEE,0.05000000,USDT,ETHUSDT,5",
  "2026-12-02 10:00:00,TRANSFER,100,USDT,,6",
  "2026-12-02 15:00:00,REALIZED_PNL,-20,USDT,ETHUSDT,7",
  "2026-12-02 15:00:00,COMMISSION,-1.51000000,USDT,ETHUSDT,8",
  "2026-12-02 15:00:00,COMMISSION,-0.0001,BNB,ETHUSDT,9"
].join("\n");

test("Binance transaction history: realized pnl, commission, funding, transfer ignored", () => {
  const p = R.parseFile(BINANCE_LEDGER);
  assert.equal(p.kind, "ledger");
  assert.equal(p.exchange, "binance");
  const { s } = statsOf([BINANCE_LEDGER]);
  assert.equal(s.trades, 2);
  approx(s.gross, -10);
  approx(s.fees, -2.415); // BNB commission excluded
  approx(s.funding, -0.07);
  approx(s.net, -12.415 - 0.07);
  assert.ok(p.feeAssets.BNB >= 1);
});

test("Binance trades + same-exchange ledger: no double counting, funding kept", () => {
  const { s, merged } = statsOf([BINANCE_TRADES, BINANCE_LEDGER]);
  assert.equal(s.trades, 4);
  approx(s.gross, -5);
  approx(s.fees, -7.9325);
  approx(s.funding, -0.07);
  assert.ok(merged.notes.includes("ledger_pnl_ignored"));
  assert.ok(merged.notes.includes("ledger_fee_ignored"));
});

// ---------- OKX bills ----------
const OKX_ZH = [
  "id,关联订单id,账单类型,账单子类型,时间,余额变动,收益,手续费,币种,产品类型,产品id",
  "1,11,交易,3,2026-12-05 08:00:00,-0.5,0,-0.5,USDT,永续,BTC-USDT-SWAP",
  "2,12,交易,5,2026-12-05 10:00:00,29.5,30,-0.5,USDT,永续,BTC-USDT-SWAP",
  "3,,资金费,173,2026-12-05 12:00:00,-0.3,0,0,USDT,永续,BTC-USDT-SWAP",
  "4,13,交易,4,2026-12-06 08:00:00,-0.2,0,-0.2,USDT,永续,ETH-USDT-SWAP",
  "5,14,交易,6,2026-12-06 09:00:00,-12.2,-12,-0.2,USDT,永续,ETH-USDT-SWAP",
  "6,,划转,11,2026-12-06 10:00:00,500,0,0,USDT,,"
].join("\n");

const OKX_EN = [
  "id,Order id,Bill type,Bill sub type,Time,Balance change,PnL,Fee,Currency,Instrument type,InstId",
  "1,11,Trade,Open long,2026-12-05 08:00:00,-0.5,0,-0.5,USDT,SWAP,BTC-USDT-SWAP",
  "2,12,Trade,Close long,2026-12-05 10:00:00,29.5,30,-0.5,USDT,SWAP,BTC-USDT-SWAP",
  "3,,Funding fee,Funding fee expense,2026-12-05 12:00:00,-0.3,0,0,USDT,SWAP,BTC-USDT-SWAP",
  "4,13,Trade,Open short,2026-12-06 08:00:00,-0.2,0,-0.2,USDT,SWAP,ETH-USDT-SWAP",
  "5,14,Trade,Close short,2026-12-06 09:00:00,-12.2,-12,-0.2,USDT,SWAP,ETH-USDT-SWAP"
].join("\n");

for (const [label, csv] of [["Chinese", OKX_ZH], ["English", OKX_EN]]) {
  test("OKX bills (" + label + "): pnl, fee, funding, direction, symbol normalization", () => {
    const p = R.parseFile(csv);
    assert.equal(p.ok, true);
    assert.equal(p.kind, "ledger");
    assert.equal(p.exchange, "okx");
    const { s } = statsOf([csv]);
    assert.equal(s.trades, 2);
    approx(s.gross, 18);
    approx(s.fees, -1.4);
    approx(s.funding, -0.3);
    approx(s.net, 16.3);
    approx(s.winRate, 0.5);
    approx(s.profitFactor, 30 / 12);
    assert.deepEqual(s.bySymbol.map((r) => r.symbol).sort(), ["BTCUSDT", "ETHUSDT"]);
    const side = Object.fromEntries(s.bySide.map((d) => [d.side, d]));
    assert.equal(side.long.trades, 1);
    assert.equal(side.short.trades, 1);
  });
}

test("Binance trades + OKX bills from different exchanges are both counted", () => {
  const { s } = statsOf([BINANCE_TRADES, OKX_ZH]);
  assert.equal(s.trades, 6);
  approx(s.gross, -5 + 18);
  approx(s.fees, -7.9325 - 1.4);
  approx(s.funding, -0.3);
});

// ---------- Generic CSV ----------
const GENERIC = [
  "time,symbol,side,pnl,fee,funding,risk_u",
  "2026-12-10 01:00:00,ENAUSDT,short,15,-0.3,-0.1,10",
  "2026-12-10 02:00:00,ENAUSDT,short,-8,-0.3,0,10",
  "2026-12-10 03:00:00,XRPUSDT,long,-6,-0.2,0.05,5",
  "2026-12-10 04:00:00,XRPUSDT,long,0,-0.2,0,5"
].join("\n");

test("Generic CSV with signed fees, funding and per-row risk_u; breakeven excluded from win rate", () => {
  const p = R.parseFile(GENERIC);
  assert.equal(p.kind, "trades");
  const { s } = statsOf([GENERIC], { oneR: 10 });
  assert.equal(s.trades, 3);
  assert.equal(s.wins, 1);
  assert.equal(s.losses, 2);
  // A zero-PnL row cannot be told apart from an opening fill, so it is not counted as a close.
  assert.equal(s.breakeven, 0);
  approx(s.winRate, 1 / 3);
  approx(s.gross, 1);
  approx(s.fees, -1.0);
  approx(s.funding, -0.05);
  approx(s.net, -0.05);
  approx(s.totalR, -0.005);
  approx(s.expectancyR, -0.005 / 3);
});

test("R metrics hidden when no 1R baseline", () => {
  const { s } = statsOf([GENERIC]);
  assert.equal(s.oneR, null);
  assert.equal(s.totalR, undefined);
});

// ---------- robustness ----------
test("Zero trades: header only / empty file do not throw", () => {
  const p = R.parseFile("Uid,Time(UTC),Symbol,Side,Realized Profit,Fee\n");
  assert.equal(p.trades.length, 0);
  const e = R.parseFile("");
  assert.equal(e.ok, false);
  const s = R.computeStats([], {});
  assert.equal(s.trades, 0);
  assert.equal(s.winRate, null);
  assert.equal(s.profitFactor, null);
  assert.equal(R.markdownReport(s, { lang: "zh" }).includes("PatternRisk"), true);
});

test("Abnormal rows are skipped and counted; quoted commas and BOM handled", () => {
  const csv = "\uFEFFTime(UTC),Symbol,Side,Position Side,Realized Profit,Fee\n" +
    "2026-12-01 10:00:00,BTCUSDT,SELL,LONG,\"1,200.50\",-0.5\n" +
    "garbage,row,without,numbers,,\n" +
    "2026-12-01 11:00:00,BTCUSDT,SELL,LONG,not_a_number,abc\n" +
    "2026-12-01 12:00:00,BTCUSDT,BUY,LONG,-3.25 USDT,0.1 USDT\n";
  const p = R.parseFile(csv);
  assert.equal(p.ok, true);
  assert.equal(p.skipped, 2);
  const s = R.computeStats(R.mergeFiles([p]).events, {});
  assert.equal(s.trades, 2);
  approx(s.gross, 1200.5 - 3.25);
});

test("Semicolon-delimited CSV and manual mapping for unknown headers", () => {
  const semi = "Zeit;Markt;Seite;Ergebnis;Gebuehr\n2026-12-01 10:00:00;BTCUSDT;SELL;5;-0.1\n2026-12-01 11:00:00;BTCUSDT;BUY;-2;-0.1";
  const auto = R.parseFile(semi);
  assert.equal(auto.ok, false);
  const manual = R.parseFile(semi, { mapping: { time: 0, symbol: 1, side: 2, pnl: 3, fee: 4 } });
  assert.equal(manual.ok, true);
  const s = R.computeStats(R.mergeFiles([manual]).events, {});
  assert.equal(s.trades, 2);
  approx(s.gross, 3);
  approx(s.fees, -0.2);
});

test("Profit factor is infinite when there are no losing trades", () => {
  const csv = "time,symbol,side,pnl,fee\n2026-12-01 10:00:00,BTCUSDT,long,5,-0.1";
  const { s } = statsOf([csv]);
  assert.equal(s.profitFactor, Infinity);
  assert.equal(s.winRate, 1);
});

test("Sample dataset parses and yields a full report in both languages", () => {
  const files = R.sampleFiles();
  assert.equal(files.length, 2);
  const { s, events } = statsOf(files.map((f) => f.text), { oneR: 10 });
  assert.ok(s.trades >= 30);
  assert.ok(s.bySymbol.length >= 4);
  assert.equal(s.bySide.length, 2);
  assert.equal(s.curve.length, events.length + 1);
  const last = s.curve[s.curve.length - 1];
  approx(last.gross, s.gross, 1e-6);
  approx(last.net, s.net, 1e-6);
  approx(s.net, s.gross + s.fees + s.funding, 1e-9);
  const en = R.markdownReport(s, { lang: "en", sample: true });
  const zh = R.markdownReport(s, { lang: "zh", sample: true });
  assert.ok(en.includes("Sample dataset") && en.includes("Profit factor"));
  assert.ok(zh.includes("示例数据") && zh.includes("净盈亏"));
  const csv = R.cleanedCSV(events, 10);
  assert.ok(csv.split("\n")[0].includes("r_multiple_net"));
  assert.equal(csv.trim().split("\n").length, events.length + 1);
});

test("Max consecutive wins / losses", () => {
  const rows = [1, 2, 3, -1, -1, 4, -2, -2, -2, 1].map((p, i) => "2026-12-01 " + String(i).padStart(2, "0") + ":00:00,BTCUSDT,long," + p + ",0");
  const { s } = statsOf(["time,symbol,side,pnl,fee\n" + rows.join("\n")]);
  assert.equal(s.maxWinStreak, 3);
  assert.equal(s.maxLossStreak, 3);
});

test("GB18030-encoded Chinese CSV decodes", () => {
  // "时间,交易对,已实现盈亏,手续费" in GBK
  const header = Buffer.from([0xCA, 0xB1, 0xBC, 0xE4, 0x2C, 0xBD, 0xBB, 0xD2, 0xD7, 0xB6, 0xD4, 0x2C, 0xD2, 0xD1, 0xCA, 0xB5, 0xCF, 0xD6, 0xD3, 0xAF, 0xBF, 0xF7, 0x2C, 0xCA, 0xD6, 0xD0, 0xF8, 0xB7, 0xD1]);
  const body = Buffer.from("\n2026-12-01 10:00:00,BTCUSDT,5,0.1\n");
  const txt = R.decodeBytes(Buffer.concat([header, body]));
  const p = R.parseFile(txt);
  assert.equal(p.ok, true);
  assert.equal(p.trades.length, 1);
  approx(p.trades[0].pnl, 5);
});

// ---------- Loss Leak Mirror ----------
function mirrorOf(rows, opts) {
  // rows: [time, symbol, side, pnl, fee?, type?]
  const csv = "time,symbol,side,pnl,fee,type\n" + rows.map((r) => r.join(",")).join("\n");
  const p = R.parseFile(csv);
  assert.ok(p.ok);
  const m = R.mergeFiles([p]);
  return { events: m.events, mr: R.lossLeakMirror(m.events, opts || {}), s: R.computeStats(m.events, opts || {}) };
}
const sumNet = (events, set) => events.reduce((a, e, i) => a + (set && set.has(i) ? 0 : e.pnl + e.fee + e.funding), 0);

test("Mirror leak 1: fees + funding drag shown with shares, never removed", () => {
  const { mr } = mirrorOf([
    ["2026-12-01 10:00:00", "BTCUSDT", "long", 100, -2],
    ["2026-12-01 12:00:00", "BTCUSDT", "long", -10, -1]
  ]);
  approx(mr.categories.costs.drag, 3);
  approx(mr.categories.costs.shareOfGrossProfit, 0.03);
  approx(mr.categories.costs.shareOfGrossLoss, 0.3);
  approx(mr.disciplineNet, mr.actualNet);
  approx(mr.actualNet, 87);
});

test("Mirror leak 2: oversized by median loss (no 1R) and liquidation tag", () => {
  const { mr } = mirrorOf([
    ["2026-12-01 01:00:00", "BTCUSDT", "long", -10, 0],
    ["2026-12-02 01:00:00", "BTCUSDT", "long", -10, 0],
    ["2026-12-03 01:00:00", "BTCUSDT", "long", -12, 0],
    ["2026-12-04 01:00:00", "BTCUSDT", "long", -40, 0],
    ["2026-12-05 01:00:00", "ETHUSDT", "short", -5, 0, "强平"]
  ]);
  assert.equal(mr.basis, "median");
  approx(mr.medianLoss, 10);
  approx(mr.threshold, 25);
  assert.equal(mr.categories.oversized.count, 2); // -40 by size, -5 by liquidation tag
  assert.equal(mr.categories.oversized.liquidations, 1);
  approx(mr.categories.oversized.impact, 45);
});

test("Mirror leak 2: 1R baseline switches threshold to 1.5 x 1R", () => {
  const rows = [
    ["2026-12-01 01:00:00", "BTCUSDT", "long", -10, 0],
    ["2026-12-02 01:00:00", "BTCUSDT", "long", -16, 0],
    ["2026-12-03 01:00:00", "BTCUSDT", "long", -41, 0]
  ];
  const a = mirrorOf(rows).mr;
  assert.equal(a.categories.oversized.count, 1);
  const b = mirrorOf(rows, { oneR: 10 }).mr;
  assert.equal(b.basis, "oneR");
  approx(b.threshold, 15);
  assert.equal(b.categories.oversized.count, 2);
});

test("Mirror leak 3: revenge re-entry within window only after a losing close", () => {
  const { mr } = mirrorOf([
    ["2026-12-01 10:00:00", "BTCUSDT", "long", -10, 0],
    ["2026-12-01 10:20:00", "ETHUSDT", "long", -6, 0],   // 20 min after loss -> revenge
    ["2026-12-01 10:40:00", "ETHUSDT", "long", 8, 0],    // winner -> not revenge
    ["2026-12-01 10:50:00", "SOLUSDT", "long", -4, 0],   // previous close was a win -> not revenge
    ["2026-12-01 13:00:00", "SOLUSDT", "long", -3, 0],   // previous loss but 130 min later -> not revenge
    ["2026-12-01 13:30:00", "SOLUSDT", "long", -3, 0]    // 30 min after loss -> revenge (inclusive)
  ]);
  assert.equal(mr.categories.revenge.count, 2);
  approx(mr.categories.revenge.impact, 9);
});

test("Mirror leak 4: overtrading counts losing closes beyond the M-th close of a UTC day", () => {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push(["2026-12-01 " + String(i + 1).padStart(2, "0") + ":00:00", "BTCUSDT", "long", i === 6 ? 5 : -2, 0]);
  rows.push(["2026-12-02 01:00:00", "BTCUSDT", "long", -9, 0]);
  const { mr } = mirrorOf(rows);
  assert.equal(mr.categories.overtrading.count, 1); // 7th is a winner, 8th is a loser
  approx(mr.categories.overtrading.impact, 2);
  assert.equal(mr.overDays.length, 1);
  assert.equal(mr.overDays[0].closes, 8);
});

test("Mirror union: a record hitting several rules is removed only once", () => {
  // 8 closes on one day; the 8th is a big loss 10 min after a loss -> oversized + revenge + overtrading
  const rows = [];
  for (let i = 0; i < 6; i++) rows.push(["2026-12-01 " + String(i + 1).padStart(2, "0") + ":00:00", "BTCUSDT", "long", i % 2 ? 4 : -4, 0]);
  rows.push(["2026-12-01 08:00:00", "BTCUSDT", "long", -4, 0]);
  rows.push(["2026-12-01 08:10:00", "BTCUSDT", "long", -50, 0]);
  const { mr, events, s } = mirrorOf(rows);
  assert.equal(mr.categories.oversized.count, 1);
  assert.equal(mr.categories.revenge.count, 1);
  assert.equal(mr.categories.overtrading.count, 2);
  assert.equal(mr.overlap, 1);
  assert.equal(mr.removedCount, 2);
  approx(mr.actualNet, s.net);
  approx(mr.saved, 54);
  approx(mr.disciplineNet, mr.actualNet + 54);
  const last = mr.curve[mr.curve.length - 1];
  approx(last.actual, mr.actualNet);
  approx(last.discipline, mr.disciplineNet);
  // independent sum exceeds union savings by the overlapped record
  const indep = mr.categories.oversized.impact + mr.categories.revenge.impact + mr.categories.overtrading.impact;
  assert.ok(indep > mr.saved);
});

test("Mirror custom thresholds take effect and unchecked leaks are kept", () => {
  const rows = [
    ["2026-12-01 10:00:00", "BTCUSDT", "long", -10, 0],
    ["2026-12-01 10:45:00", "ETHUSDT", "long", -6, 0]
  ];
  assert.equal(mirrorOf(rows).mr.categories.revenge.count, 0);
  assert.equal(mirrorOf(rows, { revengeMinutes: 60 }).mr.categories.revenge.count, 1);
  const day = [];
  for (let i = 0; i < 4; i++) day.push(["2026-12-02 " + String(i + 1).padStart(2, "0") + ":00:00", "BTCUSDT", "long", -3, 0]);
  assert.equal(mirrorOf(day).mr.categories.overtrading.count, 0);
  assert.equal(mirrorOf(day, { maxTradesPerDay: 2 }).mr.categories.overtrading.count, 2);
  const loose = mirrorOf([["2026-12-03 01:00:00", "BTCUSDT", "long", -10, 0], ["2026-12-04 01:00:00", "BTCUSDT", "long", -10, 0], ["2026-12-05 01:00:00", "BTCUSDT", "long", -22, 0]]).mr;
  assert.equal(loose.categories.oversized.count, 0);
  const strict = mirrorOf([["2026-12-03 01:00:00", "BTCUSDT", "long", -10, 0], ["2026-12-04 01:00:00", "BTCUSDT", "long", -10, 0], ["2026-12-05 01:00:00", "BTCUSDT", "long", -22, 0]], { oversizeMedianMult: 2 }).mr;
  assert.equal(strict.categories.oversized.count, 1);
  const off = mirrorOf(rows, { revengeMinutes: 60, include: { oversized: false, revenge: false, overtrading: false } }).mr;
  assert.equal(off.removedCount, 0);
  approx(off.saved, 0);
});

test("Mirror boundaries: empty input and all-winning records", () => {
  const e = R.lossLeakMirror([], {});
  assert.equal(e.closes, 0);
  approx(e.actualNet, 0);
  approx(e.disciplineNet, 0);
  approx(e.saved, 0);
  assert.equal(e.flagged.length, 0);
  assert.equal(e.biggest, null);
  assert.equal(e.curve.length, 1);
  const { mr } = mirrorOf([
    ["2026-12-01 10:00:00", "BTCUSDT", "long", 5, -0.1],
    ["2026-12-01 10:10:00", "BTCUSDT", "long", 7, -0.1]
  ]);
  assert.equal(mr.flagged.length, 0);
  assert.equal(mr.threshold, null);
  approx(mr.saved, 0);
  approx(mr.disciplineNet, mr.actualNet);
});

test("Mirror on sample dataset hits oversized, revenge and overtrading; markdown includes the section", () => {
  const files = R.sampleFiles();
  const m = R.mergeFiles(files.map((f) => R.parseFile(f.text)));
  const s = R.computeStats(m.events, {});
  const mr = R.lossLeakMirror(m.events, {});
  assert.ok(mr.categories.oversized.count >= 1 && mr.categories.oversized.liquidations >= 1);
  assert.ok(mr.categories.revenge.count >= 1);
  assert.ok(mr.categories.overtrading.count >= 1);
  assert.ok(mr.actualNet < 0);
  assert.ok(mr.saved > 0);
  assert.ok(mr.disciplineNet > mr.actualNet);
  approx(mr.actualNet, s.net);
  const ids = new Set(mr.union.map((c) => c.ei));
  assert.equal(ids.size, mr.removedCount);
  const zh = R.markdownReport(s, { lang: "zh", sample: true, mirror: mr });
  const en = R.markdownReport(s, { lang: "en", sample: true, mirror: mr });
  assert.ok(zh.includes("合约亏损照妖镜归因 & 纪律挽损测算"));
  assert.ok(en.includes("Loss Leak Mirror & discipline what-if"));
});
