/* PatternRisk CSV Review — UI. All processing is local; no network requests are made. */
(function () {
  "use strict";
  var R = window.PRReview;
  var LANG_KEY = "patternrisk_lang";
  var $ = function (id) { return document.getElementById(id); };
  var lang = "en";
  var files = []; // {id, name, text, sample, mapping, kind, parsed}
  var nextId = 1;
  var sortKey = "net", sortDir = -1;
  var lastStats = null, lastEvents = [], lastSample = false;

  var T = {
    en: {
      title: "PatternRisk — Binance / OKX Futures CSV Trade Review Workbench",
      "nav.home": "Home", "nav.calc": "Position Calculator", "nav.fib": "Fib Calculator", "nav.rev": "CSV Review", "nav.contact": "Contact",
      "hero.eyebrow": "Free tool · Binance & OKX perpetual futures", "hero.sub": "CSV Trade Review Workbench",
      "hero.lead": "Drop your Binance USDⓈ-M Futures or OKX perpetual futures CSV exports and get win rate, profit factor, fee & funding drag, net PnL, drawdown, R-multiples, an equity curve and symbol / long-short breakdowns — plus Markdown and CSV exports.",
      privacy: "100% client-side, zero upload — all CSV parsing and statistics run locally in your browser. Your trade records are never uploaded to any server. This site uses anonymous page-view counting only (no cookies); your CSV and trade data is still processed 100% locally in your browser, zero upload.",
      "in.title": "1 · Load trade records", "in.sub": "Supports multiple files at once. Column headers are detected automatically in English and Chinese.",
      "drop.big": "Drag & drop CSV files here", "drop.small": "or choose files from your device (.csv, .txt)",
      "btn.pick": "Choose CSV files", "btn.sample": "Load Sample Data", "btn.sampleTag": "SAMPLE", "btn.clear": "Clear",
      "fmt.binance": "Binance Futures · Trade History / Transaction History", "fmt.okx": "OKX Perpetual · Bills / Order History", "fmt.generic": "Generic · time, symbol, side, pnl, fee, funding, risk_u",
      "r.label": "1R baseline (optional)", "r.hint": "e.g. 10 = max planned loss per trade in U",
      "sample.banner": "Sample dataset — illustrative Binance + OKX records generated for demonstration, not a real account.",
      "kpi.title": "2 · Performance overview", "btn.md": "Export Markdown report", "btn.csv": "Export cleaned CSV",
      "eq.title": "3 · Equity curve", "eq.sub": "Cumulative gross realized PnL vs. net PnL after fees and funding. The gap between the lines is the fee & funding drag.",
      "eq.gross": "Gross realized PnL", "eq.net": "Net PnL (after fees & funding)", "eq.gap": "Fee & funding drag",
      "mir.title": "4 · Loss Leak Mirror & discipline what-if",
      "mir.sub": "Transparent, adjustable rules split your losses into four leaks, then simulate what your net PnL would have been without the rule-breaking trades.",
      "btn.png": "Export comparison card PNG",
      "mir.rev": "Revenge window (minutes)", "mir.day": "Max closes per UTC day", "mir.multR": "Oversized if net loss > × 1R", "mir.multM": "No 1R: oversized if net loss > × median loss",
      "mir.basisR": "Oversized threshold: net loss > {m} × 1R ({r} U) = {t} U, or any close marked liquidation / 强平 / 爆仓 / ADL.",
      "mir.basisM": "Oversized threshold (no 1R baseline): net loss > {m} × median losing close ({med} U) = {t} U, or any close marked liquidation / 强平 / 爆仓 / ADL.",
      "mir.basisNone": "No losing closes and no 1R baseline: oversized detection uses liquidation / ADL tags only.",
      "leak.costs": "1 · Fees + funding drag", "leak.costs.s": "{gp} of gross profit · {gl} of gross loss · friction cost, not removed",
      "leak.oversized": "Oversized loss / liquidation", "leak.revenge": "Revenge re-entry", "leak.overtrading": "Overtrading",
      "leak.n": "2 · Oversized loss / liquidation", "leak.n.s": "{n} records · {q} liquidation / ADL tagged",
      "leak.r": "3 · Revenge re-entry", "leak.r.s": "{n} records · within {m} min after a loss",
      "leak.o": "4 · Overtrading", "leak.o.s": "{n} records · {d} day(s) over {m} closes",
      "leak.biggest": "BIGGEST",
      "sim.title": "What-if discipline simulator", "sim.sub": "Tick the leaks you would have avoided. Each trade is removed at most once, even if it breaks several rules.",
      "sim.note": "Behavioural rules are heuristics on closing records. Net per close = realized PnL + fee + funding booked on that closing record. The discipline curve is a what-if, not a promise.",
      "sim.actual": "Actual net PnL", "sim.disc": "Discipline net PnL", "sim.disc.s": "{n} rule-breaking records removed (union)",
      "sim.saved.pos": "Saved by discipline", "sim.saved.less": "less lost / more earned if disciplined", "sim.saved.zero": "No difference with the current selection", "sim.saved.neg": "Discipline result is lower with the current selection",
      "cmp.title": "Actual equity vs discipline equity", "cmp.actual": "Actual net equity", "cmp.disc": "Discipline net equity", "cmp.gap": "Discipline savings gap",
      "viol.title": "Flagged records", "viol.time": "Time (UTC)", "viol.net": "Net (U)", "viol.tags": "Rule tags", "viol.none": "No rule-breaking records detected with the current thresholds.",
      "viol.liq": "Liquidation / ADL", "viol.kept": "not selected",
      "fm.12": "Loss Leak Mirror: oversized = net-losing close beyond the threshold (× 1R when a 1R baseline is set, otherwise × median losing close) or marked liquidation / ADL; revenge = net-losing close within N minutes after a net-losing close; overtrading = net-losing closes beyond the first M closes of the same UTC day. Category impacts are independent; the discipline result removes the union, each record once. Fees and funding are shown separately and never removed.",
      "sym.title": "5 · By symbol", "sym.sub": "Click a column header to sort.",
      "side.title": "6 · Long vs short", "side.sub": "Closed trades by position direction.", "side.note": "Net per side includes fees on the closing fills; opening fees and funding are in the totals above.",
      "th.symbol": "Symbol", "th.trades": "Trades", "th.win": "Win rate", "th.gross": "Gross PnL", "th.costs": "Fees + funding", "th.net": "Net PnL", "th.side": "Side",
      "fm.title": "Formulas, supported formats & assumptions",
      "fm.1": "Closed trade = one closing fill / realized-PnL record with non-zero realized PnL. Partial take-profits are counted as separate closing records.",
      "fm.2": "Win rate = <code>winning closes ÷ (winning + losing closes)</code>; breakeven closes are excluded from the denominator.",
      "fm.3": "Gross PnL = <code>Σ realized PnL</code>. Net PnL = <code>gross + Σ fees + Σ funding</code> (fees and funding are signed cash flows: negative = paid).",
      "fm.4": "Profit factor = <code>Σ winning PnL ÷ |Σ losing PnL|</code>. Payoff ratio = <code>average win ÷ |average loss|</code>.",
      "fm.5": "Fee & funding drag = <code>−(Σ fees + Σ funding)</code>; its share = <code>drag ÷ Σ winning PnL</code>.",
      "fm.6": "Max drawdown (estimated) = largest peak-to-trough decline of the cumulative net equity curve, starting from 0.",
      "fm.7": "With a 1R baseline: trade R = <code>net result of the close ÷ (row risk_u or 1R)</code>; total R = <code>net PnL ÷ 1R</code>; expectancy = <code>total R ÷ closed trades</code>.",
      "fm.8": "Direction: hedge-mode Position Side is used when present (Binance LONG/SHORT, OKX close-long/close-short subtypes); in one-way mode a SELL that realizes PnL is treated as closing a long and a BUY as closing a short.",
      "fm.9": "Binance Transaction History: REALIZED_PNL, COMMISSION and FUNDING_FEE rows are classified by type. If a Binance trade history with fees is loaded too, the ledger's realized PnL and commissions are skipped to avoid double counting, while funding fees are kept.",
      "fm.10": "Fees charged in a non-stablecoin asset (e.g. BNB fee discount) are excluded from USDT totals and reported as a warning. Timestamps without a time zone are read as UTC, as exported by the exchanges.",
      "fm.11": "If headers are not recognized, use the column-mapping panel on the file card to assign time, symbol, side, PnL, fee, funding and type columns, then preview the first rows.",
      "note.disclaimer": "PatternRisk is research and risk-management software. Nothing on this site is investment advice or a solicitation to trade. Trading perpetual futures with leverage involves substantial risk of loss.",
      "ft.note": "Research & risk-management software · Not investment advice",
      // dynamic
      "src.binance": "Binance Futures", "src.binance_zh": "Binance Futures (Chinese headers)", "src.okx": "OKX", "src.okx_zh": "OKX (Chinese headers)", "src.generic": "Generic CSV",
      "kind.trades": "trade-level", "kind.ledger": "ledger / bills", "kind.unknown": "unrecognized",
      rowsN: "{n} rows", closesN: "{n} closing records", skippedN: "{n} rows skipped",
      mapShow: "Column mapping & preview", mapHide: "Hide mapping", mapKind: "File type", mapAuto: "Auto-detect",
      apply: "Apply mapping", remove: "Remove", preview: "Preview (first rows)", none: "— not used —",
      sampleTag: "SAMPLE DATASET",
      "f.time": "Time", "f.symbol": "Symbol", "f.side": "Side", "f.posSide": "Position side", "f.action": "Action", "f.pnl": "Realized PnL", "f.fee": "Fee", "f.feeAsset": "Fee asset", "f.funding": "Funding", "f.type": "Type", "f.subType": "Sub-type", "f.amount": "Amount / balance change", "f.asset": "Asset", "f.risk": "Risk (risk_u)", "f.tradeId": "Trade / bill ID",
      statusEmpty: "No data loaded yet. Load your CSV exports or click “Load Sample Data”.",
      statusOk: "{f} file(s) · {r} normalized records · {c} closing records",
      errUnrecognized: "“{name}”: headers not recognized. Open “Column mapping & preview” to assign the columns manually.",
      errEmpty: "“{name}” is empty or contains no rows.",
      errRead: "Could not read “{name}”.",
      errNoCloses: "No closed trades with realized PnL were found in the loaded files.",
      warnSkipped: "{n} row(s) could not be parsed and were skipped.",
      warnFeeAsset: "Fees paid in {a} were excluded from USDT totals.",
      warnLedgerPnl: "Realized PnL from a ledger file of the same exchange was skipped because a trade-level file is loaded (avoids double counting).",
      warnLedgerFee: "Commission rows from a ledger file were skipped because the trade-level file already includes fees (avoids double counting).",
      warnR: "1R baseline must be a positive number; R metrics are hidden.",
      period: "Period (UTC): {a} → {b} · Sources: {s}",
      "k.trades": "Closed trades", "k.trades.s": "W / L / BE: {w} / {l} / {b}",
      "k.win": "Win rate", "k.win.s": "{w} wins · {l} losses",
      "k.gross": "Gross realized PnL", "k.gross.s": "Gross profit {p} · gross loss {n}",
      "k.costs": "Fees + funding", "k.costs.s": "Fees {f} · funding {g}",
      "k.drag": "Fee & funding drag", "k.drag.s": "{p} of gross profit",
      "k.net": "Net PnL", "k.net.s": "Gross + fees + funding",
      "k.pf": "Profit factor", "k.pf.s": "Payoff ratio {p}",
      "k.avg": "Avg win / avg loss", "k.avg.s": "Expectancy per trade {e}",
      "k.max": "Largest win / loss", "k.max.s": "Single closing records",
      "k.streak": "Max win / loss streak", "k.streak.s": "Consecutive closing records",
      "k.mdd": "Max drawdown (est.)", "k.mdd.s": "Net equity, peak to trough",
      "k.rows": "Records processed", "k.rows.s": "Including opening fills, fees & funding",
      "r.total": "Total R (net)", "r.exp": "Expectancy (R)", "r.dd": "Max drawdown (R)", "r.base": "1R baseline", "r.unit": "R",
      long: "Long", short: "Short", unknown: "Unknown",
      "ax.records": "Records (chronological)", "ax.pnl": "Cumulative PnL (U)"
    },
    zh: {
      title: "PatternRisk — 币安 / 欧易合约 CSV 复盘工作台",
      "nav.home": "首页", "nav.calc": "仓位计算器", "nav.fib": "斐波计算器", "nav.rev": "复盘工作台", "nav.contact": "联系我们",
      "hero.eyebrow": "免费工具 · 币安与欧易永续合约", "hero.sub": "CSV 交易复盘工作台",
      "hero.lead": "拖入币安 U 本位合约或欧易永续合约导出的 CSV，即可得到胜率、盈亏比、手续费与资金费损耗、净盈亏、最大回撤、R 倍数、净值曲线，以及按币种和多空方向的拆解，并支持导出 Markdown 简报与清洗后的 CSV。",
      privacy: "所有 CSV 解析与统计均在您的浏览器本地完成，不会向任何服务器上传交易记录（100% 本地运行，零上传）。本站仅使用匿名页面访问计数，无 Cookie；CSV 与交易数据仍 100% 浏览器本地处理、零上传。",
      "in.title": "1 · 导入交易记录", "in.sub": "支持一次导入多个文件，自动识别中英文列头。",
      "drop.big": "将 CSV 文件拖拽到这里", "drop.small": "或从设备中选择文件（.csv、.txt）",
      "btn.pick": "选择 CSV 文件", "btn.sample": "加载示例数据", "btn.sampleTag": "示例", "btn.clear": "清空",
      "fmt.binance": "币安合约 · 成交历史 / 资金流水", "fmt.okx": "欧易永续 · 账单 / 订单历史", "fmt.generic": "通用 · time, symbol, side, pnl, fee, funding, risk_u",
      "r.label": "1R 基准（可选）", "r.hint": "例如 10 = 单笔计划最大亏损 10U",
      "sample.banner": "示例数据 —— 为演示生成的币安 + 欧易模拟记录，并非真实账户。",
      "kpi.title": "2 · 绩效概览", "btn.md": "导出 Markdown 复盘简报", "btn.csv": "导出清洗后的 CSV",
      "eq.title": "3 · 净值曲线", "eq.sub": "累计毛已实现盈亏 与 扣除手续费和资金费后的净盈亏对比，两条线之间的差距即费用损耗。",
      "eq.gross": "毛已实现盈亏", "eq.net": "净盈亏（扣费后）", "eq.gap": "手续费与资金费损耗",
      "mir.title": "4 · 合约亏损照妖镜 & 纪律模拟",
      "mir.sub": "用完全透明、可调阈值的规则，把亏损拆成四类漏洞，并模拟剔除违规单后「假如按纪律执行」的净盈亏。",
      "btn.png": "导出对比分享图 PNG",
      "mir.rev": "上头重入窗口（分钟）", "mir.day": "单日（UTC）最多平仓笔数", "mir.multR": "净亏 > × 1R 判为超损", "mir.multM": "未设 1R：净亏 > × 中位亏损额 判为超损",
      "mir.basisR": "超损口径：单笔净亏 > {m} × 1R（{r} U）= {t} U，或平仓记录含强平 / 爆仓 / liquidation / ADL 标记。",
      "mir.basisM": "超损口径（未设 1R 基准）：单笔净亏 > {m} × 中位亏损额（{med} U）= {t} U，或平仓记录含强平 / 爆仓 / liquidation / ADL 标记。",
      "mir.basisNone": "没有亏损平仓且未设 1R 基准：超损仅按强平 / ADL 标记识别。",
      "leak.costs": "1 · 手续费 + 资金费失血", "leak.costs.s": "占毛盈利 {gp} · 占总亏损 {gl} · 摩擦成本，不剔除",
      "leak.oversized": "超损 / 疑似强平", "leak.revenge": "上头重入", "leak.overtrading": "过度交易",
      "leak.n": "2 · 超损 / 疑似强平失控单", "leak.n.s": "{n} 笔 · 其中强平 / ADL 标记 {q} 笔",
      "leak.r": "3 · 亏损后上头重入", "leak.r.s": "{n} 笔 · 亏损后 {m} 分钟内再亏",
      "leak.o": "4 · 单日过度交易", "leak.o.s": "{n} 笔 · {d} 天超过 {m} 笔",
      "leak.biggest": "最大漏洞",
      "sim.title": "假如按纪律执行 · 互动模拟", "sim.sub": "勾选你本可以避免的违规项；同一笔即使命中多条规则也最多只剔除一次。",
      "sim.note": "行为类规则为基于平仓记录的启发式判定。单笔净额 = 该平仓记录的已实现盈亏 + 手续费 + 资金费。纪律曲线为测算结果，并非承诺收益。",
      "sim.actual": "实际净盈亏", "sim.disc": "纪律净盈亏", "sim.disc.s": "{n} 笔违规单已剔除（并集去重）",
      "sim.saved.pos": "按纪律可少亏 / 多赚", "sim.saved.less": "按纪律执行的差额", "sim.saved.zero": "当前勾选下没有差额", "sim.saved.neg": "当前勾选下纪律结果反而更低",
      "cmp.title": "实际净值 vs 纪律净值对比曲线", "cmp.actual": "实际净值（扣费后）", "cmp.disc": "纪律净值（剔除勾选违规单）", "cmp.gap": "纪律挽损缺口",
      "viol.title": "违规明细快查表", "viol.time": "时间（UTC）", "viol.net": "净额（U）", "viol.tags": "违规标签", "viol.none": "当前阈值下未检测到违规记录。",
      "viol.liq": "强平 / ADL", "viol.kept": "未勾选",
      "fm.12": "亏损照妖镜：超损 = 净亏超过阈值（设置 1R 时按 × 1R，否则按 × 中位亏损额）或带强平 / ADL 标记的平仓；上头重入 = 亏损平仓后 N 分钟内再次净亏平仓；过度交易 = 同一 UTC 自然日第 M 笔之后的超额净亏平仓。各类独立计算影响；纪律结果按并集剔除，每笔只扣一次。手续费与资金费单独展示，不参与剔除。",
      "sym.title": "5 · 按币种拆解", "sym.sub": "点击表头可排序。",
      "side.title": "6 · 多空方向拆解", "side.sub": "按持仓方向统计平仓记录。", "side.note": "各方向净盈亏包含平仓成交的手续费；开仓手续费与资金费计入上方总计。",
      "th.symbol": "币种", "th.trades": "笔数", "th.win": "胜率", "th.gross": "毛盈亏", "th.costs": "手续费 + 资金费", "th.net": "净盈亏", "th.side": "方向",
      "fm.title": "公式、支持格式与假设说明",
      "fm.1": "平仓笔数 = 一条已实现盈亏不为零的平仓成交 / 已实现盈亏记录。分批止盈按多条平仓记录分别计数。",
      "fm.2": "胜率 = <code>盈利平仓笔数 ÷（盈利 + 亏损平仓笔数）</code>；盈亏为零的平仓不计入分母。",
      "fm.3": "总毛盈亏 = <code>Σ 已实现盈亏</code>。净盈亏 = <code>毛盈亏 + Σ 手续费 + Σ 资金费</code>（手续费与资金费为带符号现金流，负数表示支出）。",
      "fm.4": "盈亏比（Profit Factor）= <code>Σ 盈利 ÷ |Σ 亏损|</code>。平均盈亏比 = <code>平均盈利 ÷ |平均亏损|</code>。",
      "fm.5": "手续费与资金费损耗 = <code>−(Σ 手续费 + Σ 资金费)</code>；占毛盈利比例 = <code>损耗 ÷ Σ 盈利</code>。",
      "fm.6": "估算最大回撤 = 从 0 开始的累计净权益曲线上最大的峰谷回落。",
      "fm.7": "填写 1R 基准后：单笔 R = <code>该笔平仓净结果 ÷（该行 risk_u 或 1R）</code>；总 R = <code>净盈亏 ÷ 1R</code>；期望值 = <code>总 R ÷ 平仓笔数</code>。",
      "fm.8": "方向判断：有持仓方向时优先使用（币安 LONG/SHORT、欧易平多/平空子类型）；单向持仓模式下，产生已实现盈亏的卖出视为平多，买入视为平空。",
      "fm.9": "币安资金流水：按类型区分 REALIZED_PNL（已实现盈亏）、COMMISSION（手续费）与 FUNDING_FEE（资金费）。若同时导入了含手续费的币安成交历史，则跳过流水中的已实现盈亏与手续费以免重复计算，资金费仍保留。",
      "fm.10": "以非稳定币支付的手续费（如 BNB 抵扣）不计入 USDT 合计，并给出提示。不带时区的时间按交易所导出惯例视为 UTC。",
      "fm.11": "若列头无法识别，可在文件卡片的“字段映射与预览”中手动指定时间、币种、方向、盈亏、手续费、资金费与类型列，并预览前几行。",
      "note.disclaimer": "PatternRisk 是研究与风险管理软件。本站内容不构成投资建议或交易邀约。杠杆交易永续合约存在重大亏损风险。",
      "ft.note": "研究与风险管理软件 · 非投资建议",
      "src.binance": "币安合约", "src.binance_zh": "币安合约（中文列头）", "src.okx": "欧易", "src.okx_zh": "欧易（中文列头）", "src.generic": "通用 CSV",
      "kind.trades": "成交级", "kind.ledger": "流水 / 账单", "kind.unknown": "未识别",
      rowsN: "{n} 行", closesN: "{n} 条平仓记录", skippedN: "跳过 {n} 行",
      mapShow: "字段映射与预览", mapHide: "收起映射", mapKind: "文件类型", mapAuto: "自动识别",
      apply: "应用映射", remove: "移除", preview: "预览（前几行）", none: "— 不使用 —",
      sampleTag: "示例数据",
      "f.time": "时间", "f.symbol": "币种", "f.side": "方向", "f.posSide": "持仓方向", "f.action": "开平", "f.pnl": "已实现盈亏", "f.fee": "手续费", "f.feeAsset": "手续费币种", "f.funding": "资金费", "f.type": "类型", "f.subType": "子类型", "f.amount": "金额 / 余额变动", "f.asset": "资产", "f.risk": "风险（risk_u）", "f.tradeId": "成交 / 账单 ID",
      statusEmpty: "尚未导入数据。请导入 CSV 导出文件，或点击“加载示例数据”。",
      statusOk: "{f} 个文件 · {r} 条标准化记录 · {c} 条平仓记录",
      errUnrecognized: "“{name}”：无法识别列头，请展开“字段映射与预览”手动指定各列。",
      errEmpty: "“{name}” 为空或不包含数据行。",
      errRead: "无法读取“{name}”。",
      errNoCloses: "导入的文件中未找到带已实现盈亏的平仓记录。",
      warnSkipped: "有 {n} 行无法解析，已跳过。",
      warnFeeAsset: "以 {a} 支付的手续费未计入 USDT 合计。",
      warnLedgerPnl: "已导入同交易所的成交级文件，流水文件中的已实现盈亏已跳过（避免重复计算）。",
      warnLedgerFee: "成交级文件已包含手续费，流水文件中的手续费行已跳过（避免重复计算）。",
      warnR: "1R 基准必须为正数，R 指标已隐藏。",
      period: "时间范围（UTC）：{a} → {b} · 数据来源：{s}",
      "k.trades": "总平仓笔数", "k.trades.s": "盈 / 亏 / 平：{w} / {l} / {b}",
      "k.win": "胜率", "k.win.s": "{w} 盈 · {l} 亏",
      "k.gross": "总毛盈亏（已实现）", "k.gross.s": "毛盈利 {p} · 毛亏损 {n}",
      "k.costs": "手续费 + 资金费", "k.costs.s": "手续费 {f} · 资金费 {g}",
      "k.drag": "手续费与资金费损耗", "k.drag.s": "占毛盈利 {p}",
      "k.net": "净盈亏", "k.net.s": "毛盈亏 + 手续费 + 资金费",
      "k.pf": "盈亏比 Profit Factor", "k.pf.s": "平均盈亏比 {p}",
      "k.avg": "平均盈利 / 平均亏损", "k.avg.s": "单笔期望 {e}",
      "k.max": "最大单笔盈利 / 亏损", "k.max.s": "单条平仓记录",
      "k.streak": "最大连胜 / 最大连亏", "k.streak.s": "连续平仓记录",
      "k.mdd": "估算最大回撤", "k.mdd.s": "净权益峰谷回落",
      "k.rows": "处理记录数", "k.rows.s": "含开仓成交、手续费与资金费",
      "r.total": "总 R 收益（净值）", "r.exp": "期望值（R）", "r.dd": "最大回撤（R）", "r.base": "1R 基准", "r.unit": "R",
      long: "多", short: "空", unknown: "未知",
      "ax.records": "记录序号（按时间）", "ax.pnl": "累计盈亏（U）"
    }
  };

  function t(k, vars) {
    var d = T[lang] || T.en;
    var s = d[k] != null ? d[k] : (T.en[k] != null ? T.en[k] : k);
    if (vars) Object.keys(vars).forEach(function (v) { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
  }
  function readLang() { try { return localStorage.getItem(LANG_KEY) === "zh" ? "zh" : "en"; } catch (e) { return "en"; } }
  function saveLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch (e) {} }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f2(n, d) { if (n == null) return "—"; if (n === Infinity) return "∞"; if (!isFinite(n)) return "—"; return n.toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function signed(n) { if (n == null || !isFinite(n)) return f2(n); return (n > 0 ? "+" : "") + f2(n); }
  function pct(n) { return n == null || !isFinite(n) ? "—" : (n * 100).toFixed(1) + "%"; }
  function cls(n) { return n == null || !isFinite(n) || Math.abs(n) < 1e-9 ? "" : n > 0 ? "pos" : "neg"; }

  function applyLang(l) {
    lang = l === "zh" ? "zh" : "en";
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.title = t("title");
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-html]").forEach(function (el) { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
    document.querySelectorAll(".langsw button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-lang") === lang ? "true" : "false"); });
    renderAll();
  }

  // ---------- file loading ----------
  function addText(name, text, sample) {
    files.push({ id: nextId++, name: name, text: text, sample: !!sample, mapping: null, kind: null, mapOpen: false });
  }
  function readFiles(list) {
    var arr = Array.prototype.slice.call(list || []);
    if (!arr.length) return;
    // Loading real files replaces the sample dataset.
    if (files.some(function (f) { return f.sample; })) files = [];
    var pending = arr.length;
    arr.forEach(function (file) {
      var fr = new FileReader();
      fr.onload = function () { addText(file.name, R.decodeBytes(fr.result), false); if (--pending === 0) renderAll(); };
      fr.onerror = function () { showErr([t("errRead", { name: file.name })]); if (--pending === 0) renderAll(); };
      fr.readAsArrayBuffer(file);
    });
  }
  function loadSample() {
    files = [];
    R.sampleFiles().forEach(function (s) { addText(s.name, s.text, true); });
    renderAll();
  }

  // ---------- parsing ----------
  function parseAll() {
    var errors = [], warns = [];
    files.forEach(function (f) {
      var opts = {};
      if (f.mapping) opts.mapping = f.mapping;
      if (f.kind) opts.kind = f.kind;
      f.parsed = R.parseFile(f.text, opts);
      f.info = R.inspect(f.text);
      if (!f.parsed.ok) {
        if (!f.parsed.headers.length) errors.push(t("errEmpty", { name: f.name }));
        else errors.push(t("errUnrecognized", { name: f.name }));
        f.mapOpen = true;
      }
    });
    var ok = files.filter(function (f) { return f.parsed && f.parsed.ok; });
    var merged = R.mergeFiles(ok.map(function (f) { return f.parsed; }));
    var skipped = ok.reduce(function (a, f) { return a + f.parsed.skipped; }, 0);
    if (skipped) warns.push(t("warnSkipped", { n: skipped }));
    var assets = {};
    ok.forEach(function (f) { Object.keys(f.parsed.feeAssets || {}).forEach(function (a) { assets[a] = 1; }); });
    if (Object.keys(assets).length) warns.push(t("warnFeeAsset", { a: Object.keys(assets).join(", ") }));
    if (merged.notes.indexOf("ledger_pnl_ignored") >= 0) warns.push(t("warnLedgerPnl"));
    if (merged.notes.indexOf("ledger_fee_ignored") >= 0) warns.push(t("warnLedgerFee"));
    return { events: merged.events, errors: errors, warns: warns, okFiles: ok };
  }

  function showErr(list) { var el = $("errMsg"); el.innerHTML = list.length ? "<ul>" + list.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; el.classList.toggle("show", list.length > 0); }
  function showWarn(list) { var el = $("warnMsg"); el.innerHTML = list.length ? "<ul>" + list.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; el.classList.toggle("show", list.length > 0); }

  // ---------- file cards ----------
  var MAP_FIELDS = ["time", "symbol", "side", "posSide", "pnl", "fee", "funding", "type", "subType", "amount", "asset", "risk"];
  function renderFiles() {
    var box = $("files");
    box.innerHTML = "";
    files.forEach(function (f) {
      var p = f.parsed || {};
      var div = document.createElement("div");
      div.className = "file";
      var closes = p.ok ? (p.kind === "trades" ? p.trades.filter(function (x) { return x.isClose; }).length : p.ledger.filter(function (x) { return x.kind === "pnl"; }).length) : 0;
      var rowN = p.ok ? (p.kind === "trades" ? p.trades.length : p.ledger.length) : 0;
      var meta = [t("src." + (p.source || "generic")), t("rowsN", { n: rowN }), t("closesN", { n: closes })];
      if (p.skipped) meta.push(t("skippedN", { n: p.skipped }));
      var pill = p.ok ? '<span class="pill ok">' + esc(t("kind." + p.kind)) + "</span>" : '<span class="pill warn">' + esc(t("kind.unknown")) + "</span>";
      var sample = f.sample ? ' <span class="pill sample">' + esc(t("sampleTag")) + "</span>" : "";
      div.innerHTML = '<div class="top"><div><span class="name">' + esc(f.name) + "</span>" + sample + " " + pill + '<div class="meta">' + esc(meta.join(" · ")) + '</div></div>' +
        '<div class="ctl"><button type="button" class="linkbtn" data-act="map">' + esc(f.mapOpen ? t("mapHide") : t("mapShow")) + '</button><button type="button" class="linkbtn" data-act="rm">' + esc(t("remove")) + "</button></div></div>";
      if (f.mapOpen) div.appendChild(mappingPanel(f));
      div.querySelector('[data-act="map"]').addEventListener("click", function () { f.mapOpen = !f.mapOpen; renderFiles(); });
      div.querySelector('[data-act="rm"]').addEventListener("click", function () { files = files.filter(function (x) { return x.id !== f.id; }); renderAll(); });
      box.appendChild(div);
    });
  }

  function mappingPanel(f) {
    var info = f.info || R.inspect(f.text);
    var headers = info.headers || [];
    var cur = (f.parsed && f.parsed.map) || info.map || {};
    var wrap = document.createElement("div");
    var opts = function (sel) {
      return '<option value="">' + esc(t("none")) + "</option>" + headers.map(function (h, i) { return '<option value="' + i + '"' + (sel === i ? " selected" : "") + ">" + esc(h || ("#" + (i + 1))) + "</option>"; }).join("");
    };
    var kindSel = '<div class="field"><label>' + esc(t("mapKind")) + '</label><select data-kind><option value="">' + esc(t("mapAuto")) + '</option><option value="trades"' + (f.kind === "trades" ? " selected" : "") + ">" + esc(t("kind.trades")) + '</option><option value="ledger"' + (f.kind === "ledger" ? " selected" : "") + ">" + esc(t("kind.ledger")) + "</option></select></div>";
    var grid = MAP_FIELDS.map(function (fld) {
      return '<div class="field"><label>' + esc(t("f." + fld)) + '</label><select data-f="' + fld + '">' + opts(cur[fld]) + "</select></div>";
    }).join("");
    var prevRows = (info.preview || []);
    var table = '<div class="preview"><div class="muted small">' + esc(t("preview")) + '</div><div class="table-wrap"><table><thead><tr>' + headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      prevRows.map(function (r) { return "<tr>" + headers.map(function (_, i) { return "<td>" + esc(r[i]) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div></div>";
    wrap.innerHTML = '<div class="mapgrid">' + kindSel + grid + '</div><div class="actions" style="justify-content:flex-start;margin-top:10px"><button type="button" class="btn" data-act="apply">' + esc(t("apply")) + "</button></div>" + table;
    wrap.querySelector('[data-act="apply"]').addEventListener("click", function () {
      var m = {};
      wrap.querySelectorAll("select[data-f]").forEach(function (s) { m[s.getAttribute("data-f")] = s.value === "" ? -1 : Number(s.value); });
      f.mapping = m;
      f.kind = wrap.querySelector("select[data-kind]").value || null;
      renderAll();
    });
    return wrap;
  }

  // ---------- results ----------
  function kpi(label, value, sub, vcls) {
    return '<div class="kpi"><span class="k">' + esc(label) + '</span><span class="v ' + (vcls || "") + '">' + value + '</span>' + (sub ? '<span class="s">' + esc(sub) + "</span>" : "") + "</div>";
  }
  function renderKpis(s) {
    var h = "";
    h += kpi(t("k.trades"), String(s.trades), t("k.trades.s", { w: s.wins, l: s.losses, b: s.breakeven }));
    h += kpi(t("k.win"), pct(s.winRate), t("k.win.s", { w: s.wins, l: s.losses }));
    h += kpi(t("k.gross"), signed(s.gross), t("k.gross.s", { p: signed(s.grossProfit), n: signed(s.grossLoss) }), cls(s.gross));
    h += kpi(t("k.costs"), signed(s.costTotal), t("k.costs.s", { f: signed(s.fees), g: signed(s.funding) }), cls(s.costTotal));
    h += kpi(t("k.drag"), f2(s.feeDrag), t("k.drag.s", { p: pct(s.feeShareOfGrossProfit) }));
    h += kpi(t("k.net"), signed(s.net), t("k.net.s"), cls(s.net));
    h += kpi(t("k.pf"), f2(s.profitFactor), t("k.pf.s", { p: f2(s.payoffRatio) }), s.profitFactor == null ? "" : s.profitFactor >= 1 ? "pos" : "neg");
    h += kpi(t("k.avg"), '<span class="pos">' + signed(s.avgWin) + '</span> / <span class="neg">' + signed(s.avgLoss) + "</span>", t("k.avg.s", { e: signed(s.expectancy) }));
    h += kpi(t("k.max"), '<span class="pos">' + signed(s.maxWin) + '</span> / <span class="neg">' + signed(s.maxLoss) + "</span>", t("k.max.s"));
    h += kpi(t("k.streak"), '<span class="pos">' + s.maxWinStreak + '</span> / <span class="neg">' + s.maxLossStreak + "</span>", t("k.streak.s"));
    h += kpi(t("k.mdd"), f2(s.maxDrawdown), t("k.mdd.s"), s.maxDrawdown > 0 ? "neg" : "");
    h += kpi(t("k.rows"), String(s.rows), t("k.rows.s"));
    $("kpis").innerHTML = h;
    var rb = $("rkpis");
    if (s.oneR) {
      rb.hidden = false;
      rb.innerHTML = kpi(t("r.base"), f2(s.oneR) + " U") +
        kpi(t("r.total"), signed(s.totalR) + " R", "", cls(s.totalR)) +
        kpi(t("r.exp"), signed(s.expectancyR) + " R", "", cls(s.expectancyR)) +
        kpi(t("r.dd"), f2(s.maxDrawdownR) + " R", "", s.maxDrawdownR > 0 ? "neg" : "");
    } else { rb.hidden = true; rb.innerHTML = ""; }
  }

  function niceStep(range, n) {
    var raw = range / n, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / mag;
    var step = r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10;
    return step * mag;
  }
  function renderChart(s) {
    var box = $("chart");
    var c = s.curve;
    var W = 1000, H = 380, L = 74, Rr = 20, Tp = 18, B = 46;
    var n = c.length - 1;
    if (n < 1) { box.innerHTML = ""; return; }
    var vals = [];
    c.forEach(function (p) { vals.push(p.gross, p.net); });
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mn === mx) { mn -= 1; mx += 1; }
    var pad = (mx - mn) * 0.06; mn -= pad; mx += pad;
    var step = niceStep(mx - mn, 6);
    var y0 = Math.floor(mn / step) * step, y1 = Math.ceil(mx / step) * step;
    var X = function (i) { return L + (i / n) * (W - L - Rr); };
    var Y = function (v) { return Tp + (1 - (v - y0) / (y1 - y0)) * (H - Tp - B); };
    var svg = ['<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(t("eq.title")) + '" xmlns="http://www.w3.org/2000/svg">'];
    for (var v = y0; v <= y1 + step / 2; v += step) {
      var y = Y(v);
      svg.push('<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + (Math.abs(v) < step / 1e6 ? "#3b4a66" : "#1f2a3d") + '" stroke-width="1"/>');
      svg.push('<text x="' + (L - 10) + '" y="' + (y + 4).toFixed(1) + '" fill="#9aa8bd" font-size="12" text-anchor="end" font-family="inherit">' + esc(f2(v, Math.abs(step) < 1 ? 2 : Math.abs(step) < 10 ? 1 : 0)) + "</text>");
    }
    var xt = Math.min(6, n);
    for (var k = 0; k <= xt; k++) {
      var idx = Math.round((k / xt) * n);
      var x = X(idx);
      var lab = String(idx);
      var ts = c[idx].ts;
      if (ts != null && k > 0) lab = R.fmtUTC(ts).slice(5, 10);
      svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - B + 20) + '" fill="#9aa8bd" font-size="12" text-anchor="' + (k === 0 ? "start" : k === xt ? "end" : "middle") + '" font-family="inherit">' + esc(lab) + "</text>");
    }
    svg.push('<text x="' + ((L + W - Rr) / 2) + '" y="' + (H - 6) + '" fill="#9aa8bd" font-size="12" text-anchor="middle" font-family="inherit">' + esc(t("ax.records")) + "</text>");
    svg.push('<text transform="translate(16 ' + ((Tp + H - B) / 2) + ') rotate(-90)" fill="#9aa8bd" font-size="12" text-anchor="middle" font-family="inherit">' + esc(t("ax.pnl")) + "</text>");
    var pg = c.map(function (p) { return X(p.i).toFixed(1) + "," + Y(p.gross).toFixed(1); });
    var pn = c.map(function (p) { return X(p.i).toFixed(1) + "," + Y(p.net).toFixed(1); });
    var band = pg.concat(pn.slice().reverse()).join(" ");
    svg.push('<polygon points="' + band + '" fill="#f87171" opacity="0.14"/>');
    svg.push('<polyline points="' + pg.join(" ") + '" fill="none" stroke="#60a5fa" stroke-width="2.2" stroke-linejoin="round"/>');
    svg.push('<polyline points="' + pn.join(" ") + '" fill="none" stroke="#34d399" stroke-width="2.4" stroke-linejoin="round"/>');
    var last = c[c.length - 1];
    svg.push('<circle cx="' + X(last.i).toFixed(1) + '" cy="' + Y(last.net).toFixed(1) + '" r="4" fill="#34d399"/>');
    svg.push("</svg>");
    box.innerHTML = svg.join("");
  }

  function renderSymbolTable(s) {
    var rows = s.bySymbol.map(function (r) { return Object.assign({ costs: r.fees + r.funding }, r); });
    rows.sort(function (a, b) {
      var x = a[sortKey], y = b[sortKey];
      if (sortKey === "symbol") return sortDir * String(x).localeCompare(String(y));
      if (x == null) x = -Infinity; if (y == null) y = -Infinity;
      return sortDir * (x - y) || String(a.symbol).localeCompare(String(b.symbol));
    });
    document.querySelectorAll("#symTable th.sortable").forEach(function (th) {
      var k = th.getAttribute("data-k");
      var base = t("th." + (k === "costs" ? "costs" : k === "winRate" ? "win" : k));
      th.innerHTML = esc(base) + (k === sortKey ? '<span class="arr">' + (sortDir > 0 ? "▲" : "▼") + "</span>" : "");
    });
    var tb = document.querySelector("#symTable tbody");
    tb.innerHTML = rows.map(function (r) {
      return "<tr><td>" + esc(r.symbol) + "</td><td>" + r.trades + "</td><td>" + pct(r.winRate) + '</td><td class="' + cls(r.gross) + '">' + signed(r.gross) + '</td><td class="' + cls(r.costs) + '">' + signed(r.costs) + '</td><td class="' + cls(r.net) + '">' + signed(r.net) + "</td></tr>";
    }).join("");
  }
  function renderSideTable(s) {
    document.querySelector("#sideTable tbody").innerHTML = s.bySide.map(function (r) {
      return "<tr><td>" + esc(t(r.side)) + "</td><td>" + r.trades + "</td><td>" + pct(r.winRate) + '</td><td class="' + cls(r.gross) + '">' + signed(r.gross) + '</td><td class="' + cls(r.net) + '">' + signed(r.net) + "</td></tr>";
    }).join("");
  }

  function renderAll() {
    $("clearBtn").disabled = files.length === 0;
    var res = parseAll();
    renderFiles();
    var errors = res.errors.slice(), warns = res.warns.slice();
    var rRaw = $("oneR").value.trim(), oneR = null;
    if (rRaw !== "") { var rv = Number(rRaw); if (isFinite(rv) && rv > 0) oneR = rv; else warns.push(t("warnR")); }
    var isSample = files.length > 0 && files.every(function (f) { return f.sample; });
    $("sampleBanner").classList.toggle("show", isSample);
    var s = R.computeStats(res.events, { oneR: oneR });
    lastEvents = res.events; lastSample = isSample;
    if (!files.length) {
      $("status").textContent = t("statusEmpty");
      $("results").classList.remove("show");
      lastStats = null;
    } else if (s.trades === 0) {
      if (!errors.length) errors.push(t("errNoCloses"));
      $("status").textContent = "";
      $("results").classList.remove("show");
      lastStats = null;
    } else {
      $("status").textContent = t("statusOk", { f: files.length, r: s.rows, c: s.trades });
      $("results").classList.add("show");
      var srcs = res.okFiles.map(function (f) { return f.name + " (" + t("src." + (f.parsed.source || "generic")) + ")"; });
      $("period").textContent = t("period", { a: s.from != null ? R.fmtUTC(s.from) : "—", b: s.to != null ? R.fmtUTC(s.to) : "—", s: srcs.join(", ") });
      renderKpis(s);
      renderChart(s);
      renderSymbolTable(s);
      renderSideTable(s);
      lastStats = s;
      renderMirror(oneR);
    }
    showErr(errors);
    showWarn(warns);
  }

  // ---------- Loss Leak Mirror ----------
  var lastMirror = null;
  function numOr(id, d) { var v = $(id).value.trim(); if (v === "") return d; var n = Number(v); return isFinite(n) && n > 0 ? n : d; }
  function mirrorOpts(oneR) {
    return {
      oneR: oneR,
      revengeMinutes: numOr("mRev", 30), maxTradesPerDay: numOr("mDay", 6),
      oversizeRMult: numOr("mMultR", 1.5), oversizeMedianMult: numOr("mMultM", 2.5),
      include: { oversized: $("incOver").checked, revenge: $("incRev").checked, overtrading: $("incOt").checked }
    };
  }
  function tagHtml(c, inc) {
    var h = c.tags.map(function (tg) {
      var on = inc[tg];
      return '<span class="tag ' + tg + (on ? "" : " kept") + '">' + esc(t("leak." + tg)) + (on ? "" : " · " + esc(t("viol.kept"))) + "</span>";
    }).join("");
    if (c.liq) h += '<span class="tag liq">' + esc(t("viol.liq")) + "</span>";
    return h;
  }
  function renderMirror(oneR) {
    var mr = R.lossLeakMirror(lastEvents, mirrorOpts(oneR));
    lastMirror = mr;
    var P = mr.params;
    if (mr.basis === "oneR") $("mBasis").textContent = t("mir.basisR", { m: P.oversizeRMult, r: f2(P.oneR), t: f2(mr.threshold) });
    else if (mr.threshold != null) $("mBasis").textContent = t("mir.basisM", { m: P.oversizeMedianMult, med: f2(mr.medianLoss), t: f2(mr.threshold) });
    else $("mBasis").textContent = t("mir.basisNone");
    var C = mr.categories, big = mr.biggest ? mr.biggest.key : null;
    function leak(key, label, val, sub) {
      return '<div class="leak' + (big === key ? " big" : "") + '">' + (big === key ? '<span class="badge">' + esc(t("leak.biggest")) + "</span>" : "") +
        '<span class="k">' + esc(label) + '</span><span class="v' + (Math.abs(val) < 1e-9 ? " zero" : "") + '">' + (val > 1e-9 ? "−" : "") + f2(Math.abs(val)) + " U</span>" +
        '<span class="s">' + esc(sub) + "</span></div>";
    }
    $("leaks").innerHTML =
      leak("costs", t("leak.costs"), Math.max(0, C.costs.drag), t("leak.costs.s", { gp: pct(C.costs.shareOfGrossProfit), gl: pct(C.costs.shareOfGrossLoss) })) +
      leak("oversized", t("leak.n"), C.oversized.impact, t("leak.n.s", { n: C.oversized.count, q: C.oversized.liquidations })) +
      leak("revenge", t("leak.r"), C.revenge.impact, t("leak.r.s", { n: C.revenge.count, m: P.revengeMinutes })) +
      leak("overtrading", t("leak.o"), C.overtrading.impact, t("leak.o.s", { n: C.overtrading.count, d: mr.overDays.length, m: P.maxTradesPerDay }));
    var savedSub = mr.saved > 1e-9 ? t("sim.saved.less") : mr.saved < -1e-9 ? t("sim.saved.neg") : t("sim.saved.zero");
    $("simGrid").innerHTML =
      kpi(t("sim.actual"), signed(mr.actualNet) + " U", "", cls(mr.actualNet)) +
      kpi(t("sim.disc"), signed(mr.disciplineNet) + " U", t("sim.disc.s", { n: mr.removedCount }), cls(mr.disciplineNet)) +
      '<div class="kpi hero"><span class="k">' + esc(t("sim.saved.pos")) + '</span><span class="v" id="simSaved">' + (mr.saved > 1e-9 ? "+" : "") + f2(mr.saved) + ' U</span><span class="s">' + esc(savedSub) + "</span></div>";
    renderMirrorChart(mr);
    var tb = document.querySelector("#violTable tbody");
    tb.innerHTML = mr.flagged.map(function (c) {
      return "<tr><td>" + esc(c.time) + "</td><td>" + esc(c.symbol) + "</td><td>" + esc(t(c.side) || c.side) + '</td><td class="' + cls(c.net) + '">' + signed(c.net) + '</td><td class="tags">' + tagHtml(c, mr.include) + "</td></tr>";
    }).join("");
    $("violEmpty").hidden = mr.flagged.length > 0;
    document.querySelector("#violTable").hidden = mr.flagged.length === 0;
  }
  function renderMirrorChart(mr) {
    var box = $("mirrorChart");
    var c = mr.curve;
    var W = 1000, H = 380, L = 74, Rr = 20, Tp = 18, B = 46;
    var n = c.length - 1;
    if (n < 1) { box.innerHTML = ""; return; }
    var vals = [];
    c.forEach(function (p) { vals.push(p.actual, p.discipline); });
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mn === mx) { mn -= 1; mx += 1; }
    var pad = (mx - mn) * 0.06; mn -= pad; mx += pad;
    var step = niceStep(mx - mn, 6);
    var y0 = Math.floor(mn / step) * step, y1 = Math.ceil(mx / step) * step;
    var X = function (i) { return L + (i / n) * (W - L - Rr); };
    var Y = function (v) { return Tp + (1 - (v - y0) / (y1 - y0)) * (H - Tp - B); };
    var svg = ['<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(t("cmp.title")) + '" xmlns="http://www.w3.org/2000/svg">'];
    for (var v = y0; v <= y1 + step / 2; v += step) {
      var y = Y(v);
      svg.push('<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + (Math.abs(v) < step / 1e6 ? "#3b4a66" : "#1f2a3d") + '" stroke-width="1"/>');
      svg.push('<text x="' + (L - 10) + '" y="' + (y + 4).toFixed(1) + '" fill="#9aa8bd" font-size="12" text-anchor="end" font-family="inherit">' + esc(f2(v, Math.abs(step) < 1 ? 2 : Math.abs(step) < 10 ? 1 : 0)) + "</text>");
    }
    var xt = Math.min(6, n);
    for (var k = 0; k <= xt; k++) {
      var idx = Math.round((k / xt) * n);
      var x = X(idx);
      var lab = String(idx);
      var ts = c[idx].ts;
      if (ts != null && k > 0) lab = R.fmtUTC(ts).slice(5, 10);
      svg.push('<text x="' + x.toFixed(1) + '" y="' + (H - B + 20) + '" fill="#9aa8bd" font-size="12" text-anchor="' + (k === 0 ? "start" : k === xt ? "end" : "middle") + '" font-family="inherit">' + esc(lab) + "</text>");
    }
    svg.push('<text x="' + ((L + W - Rr) / 2) + '" y="' + (H - 6) + '" fill="#9aa8bd" font-size="12" text-anchor="middle" font-family="inherit">' + esc(t("ax.records")) + "</text>");
    svg.push('<text transform="translate(16 ' + ((Tp + H - B) / 2) + ') rotate(-90)" fill="#9aa8bd" font-size="12" text-anchor="middle" font-family="inherit">' + esc(t("ax.pnl")) + "</text>");
    var pa = c.map(function (p) { return X(p.i).toFixed(1) + "," + Y(p.actual).toFixed(1); });
    var pd = c.map(function (p) { return X(p.i).toFixed(1) + "," + Y(p.discipline).toFixed(1); });
    svg.push('<polygon points="' + pd.concat(pa.slice().reverse()).join(" ") + '" fill="#34d399" opacity="0.28"/>');
    svg.push('<polyline points="' + pa.join(" ") + '" fill="none" stroke="#f87171" stroke-width="2.4" stroke-linejoin="round"/>');
    svg.push('<polyline points="' + pd.join(" ") + '" fill="none" stroke="#34d399" stroke-width="2.6" stroke-linejoin="round"/>');
    var last = c[c.length - 1];
    svg.push('<circle cx="' + X(last.i).toFixed(1) + '" cy="' + Y(last.actual).toFixed(1) + '" r="4" fill="#f87171"/>');
    svg.push('<circle cx="' + X(last.i).toFixed(1) + '" cy="' + Y(last.discipline).toFixed(1) + '" r="4.5" fill="#34d399"/>');
    svg.push("</svg>");
    box.innerHTML = svg.join("");
  }

  // 1200×675 share card drawn locally on a canvas. Aggregates only: no symbols, no account data.
  function drawShareCard(mr, s, zh, sample) {
    var cv = document.createElement("canvas");
    cv.width = 1200; cv.height = 675;
    var g = cv.getContext("2d");
    var F = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif';
    var bg = g.createLinearGradient(0, 0, 1200, 675);
    bg.addColorStop(0, "#0b0f17"); bg.addColorStop(1, "#101a2b");
    g.fillStyle = bg; g.fillRect(0, 0, 1200, 675);
    var glow = g.createRadialGradient(1050, 60, 10, 1050, 60, 520);
    glow.addColorStop(0, "rgba(52,211,153,.18)"); glow.addColorStop(1, "rgba(52,211,153,0)");
    g.fillStyle = glow; g.fillRect(0, 0, 1200, 675);
    // logo + brand
    g.fillStyle = "#131a29"; roundRect(g, 56, 44, 40, 40, 9); g.fill();
    g.strokeStyle = "#34d399"; g.lineWidth = 3.2; g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); g.moveTo(61, 71); g.lineTo(68.5, 59); g.lineTo(76, 67.5); g.lineTo(83.5, 52.5); g.lineTo(91, 71); g.stroke();
    g.fillStyle = "#e6edf6"; g.font = "700 26px " + F; g.textBaseline = "alphabetic";
    g.fillText("PatternRisk", 110, 73);
    if (sample) {
      var tag = zh ? "示例数据" : "SAMPLE DATASET";
      g.font = "800 16px " + F;
      var tw = g.measureText(tag).width;
      g.strokeStyle = "rgba(96,165,250,.7)"; g.lineWidth = 1.5; roundRect(g, 262, 50, tw + 22, 28, 14); g.stroke();
      g.fillStyle = "#93c5fd"; g.fillText(tag, 273, 70);
    }
    g.fillStyle = "#e6edf6"; g.font = "800 44px " + F;
    g.fillText(zh ? "合约亏损照妖镜 · 实际 vs 纪律" : "Loss Leak Mirror · Actual vs Discipline", 56, 150);
    g.fillStyle = "#9aa8bd"; g.font = "500 20px " + F;
    var per = s.from != null ? R.fmtUTC(s.from).slice(0, 10) + " → " + R.fmtUTC(s.to).slice(0, 10) + " UTC" : "";
    g.fillText((zh ? "平仓 " : "Closed trades ") + s.trades + (zh ? " 笔" : "") + (per ? "  ·  " + per : "") + (zh ? "  ·  仅统计汇总，不含账户信息" : "  ·  aggregates only, no account data"), 56, 184);

    // three big numbers
    var boxes = [
      { l: zh ? "实际净盈亏" : "Actual net PnL", v: mr.actualNet, col: mr.actualNet < 0 ? "#f87171" : "#34d399" },
      { l: zh ? "纪律净盈亏" : "Discipline net PnL", v: mr.disciplineNet, col: mr.disciplineNet < 0 ? "#fbbf24" : "#34d399" },
      { l: zh ? "按纪律可少亏 / 多赚" : "Saved by discipline", v: mr.saved, col: "#34d399", hero: true }
    ];
    boxes.forEach(function (b, i) {
      var x = 56 + i * 366, y = 212, w = 346, h = 136;
      g.fillStyle = b.hero ? "rgba(52,211,153,.12)" : "#131a29";
      roundRect(g, x, y, w, h, 16); g.fill();
      g.strokeStyle = b.hero ? "rgba(52,211,153,.7)" : "#1f2a3d"; g.lineWidth = 2; g.stroke();
      g.fillStyle = "#9aa8bd"; g.font = "600 20px " + F; g.fillText(b.l, x + 22, y + 38);
      g.fillStyle = b.col; g.font = "800 " + (b.hero ? 50 : 44) + "px " + F;
      var txt = (b.v > 1e-9 ? "+" : "") + f2(b.v) + " U";
      g.fillText(txt, x + 22, y + 104);
    });

    // biggest leak + selection
    var names = zh ? { costs: "手续费 + 资金费失血", oversized: "超损 / 疑似强平", revenge: "上头重入", overtrading: "单日过度交易" } : { costs: "Fees + funding drag", oversized: "Oversized loss / liquidation", revenge: "Revenge re-entry", overtrading: "Overtrading" };
    g.font = "600 21px " + F; g.fillStyle = "#e6edf6";
    var bl = mr.biggest ? names[mr.biggest.key] + "  −" + f2(mr.biggest.amount) + " U" : (zh ? "无明显漏洞" : "No material leak");
    g.fillText((zh ? "最大单类漏洞：" : "Biggest leak: ") + bl, 56, 392);
    var sel = ["oversized", "revenge", "overtrading"].filter(function (k) { return mr.include[k]; }).map(function (k) { return names[k]; });
    g.fillStyle = "#9aa8bd"; g.font = "500 18px " + F;
    g.fillText((zh ? "纪律模拟剔除：" : "Discipline removes: ") + (sel.length ? sel.join(zh ? " + " : " + ") : "—") + (zh ? "（并集 " : " (union ") + mr.removedCount + (zh ? " 笔，每笔只扣一次）" : " records, each once)"), 56, 422);

    // mini chart
    var cx = 56, cy = 444, cw = 1088, ch = 160;
    g.fillStyle = "#0f1522"; roundRect(g, cx, cy, cw, ch, 14); g.fill();
    g.strokeStyle = "#1f2a3d"; g.lineWidth = 1.5; g.stroke();
    var c = mr.curve, n = c.length - 1;
    if (n >= 1) {
      var vals = []; c.forEach(function (p) { vals.push(p.actual, p.discipline); });
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
      if (mn === mx) { mn -= 1; mx += 1; }
      var pad = (mx - mn) * 0.1; mn -= pad; mx += pad;
      var X = function (i) { return cx + 18 + (i / n) * (cw - 36); };
      var Y = function (v) { return cy + 14 + (1 - (v - mn) / (mx - mn)) * (ch - 28); };
      if (mn < 0 && mx > 0) { g.strokeStyle = "#3b4a66"; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(n), Y(0)); g.stroke(); }
      g.beginPath();
      c.forEach(function (p, i) { if (i === 0) g.moveTo(X(p.i), Y(p.discipline)); else g.lineTo(X(p.i), Y(p.discipline)); });
      for (var j = c.length - 1; j >= 0; j--) g.lineTo(X(c[j].i), Y(c[j].actual));
      g.closePath(); g.fillStyle = "rgba(52,211,153,.28)"; g.fill();
      [[ "actual", "#f87171"], ["discipline", "#34d399"]].forEach(function (ln) {
        g.beginPath(); c.forEach(function (p, i) { if (i === 0) g.moveTo(X(p.i), Y(p[ln[0]])); else g.lineTo(X(p.i), Y(p[ln[0]])); });
        g.strokeStyle = ln[1]; g.lineWidth = 3; g.lineJoin = "round"; g.stroke();
      });
    }
    // legend + footer
    g.font = "600 17px " + F;
    var lx = 56;
    [[ "#f87171", 4, zh ? "实际净值" : "Actual net equity"], ["#34d399", 4, zh ? "纪律净值" : "Discipline net equity"], ["rgba(52,211,153,.35)", 12, zh ? "纪律挽损缺口" : "Discipline savings gap"]].forEach(function (lg) {
      g.fillStyle = lg[0]; g.fillRect(lx, lg[1] === 4 ? 630 : 625, 26, lg[1]);
      g.fillStyle = "#cbd5e1"; g.fillText(lg[2], lx + 34, 637);
      lx += 34 + g.measureText(lg[2]).width + 30;
    });
    g.fillStyle = "#34d399"; g.font = "700 19px " + F; g.textAlign = "right";
    g.fillText("patternrisk.xyz/review", 1144, 638);
    g.textAlign = "left";
    return cv;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function exportPng() {
    if (!lastStats || !lastMirror) return;
    var cv = drawShareCard(lastMirror, lastStats, lang === "zh", lastSample);
    var name = "patternrisk_loss_leak_mirror_" + (lastSample ? "sample_" : "") + stamp() + (lang === "zh" ? "_zh" : "_en") + ".png";
    var done = function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
    };
    if (cv.toBlob) cv.toBlob(done, "image/png");
    else { var a = document.createElement("a"); a.href = cv.toDataURL("image/png"); a.download = name; a.click(); }
  }

  // ---------- export ----------
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); }
  function exportMd() {
    if (!lastStats) return;
    var srcs = files.filter(function (f) { return f.parsed && f.parsed.ok; }).map(function (f) { return f.name; });
    var md = R.markdownReport(lastStats, { lang: lang, sample: lastSample, sources: srcs, mirror: lastMirror });
    download("patternrisk_review_" + (lastSample ? "sample_" : "") + stamp() + (lang === "zh" ? "_zh" : "_en") + ".md", md, "text/markdown;charset=utf-8");
  }
  function exportCsv() {
    if (!lastStats) return;
    download("patternrisk_review_cleaned_" + (lastSample ? "sample_" : "") + stamp() + ".csv", R.cleanedCSV(lastEvents, lastStats.oneR), "text/csv;charset=utf-8");
  }

  // ---------- events ----------
  var drop = $("drop");
  $("pickBtn").addEventListener("click", function () { $("fileInput").click(); });
  $("fileInput").addEventListener("change", function (e) { readFiles(e.target.files); e.target.value = ""; });
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) readFiles(e.dataTransfer.files); });
  window.addEventListener("dragover", function (e) { e.preventDefault(); });
  window.addEventListener("drop", function (e) { e.preventDefault(); });
  $("sampleBtn").addEventListener("click", loadSample);
  $("clearBtn").addEventListener("click", function () { files = []; renderAll(); });
  $("oneR").addEventListener("input", renderAll);
  $("expMd").addEventListener("click", exportMd);
  $("expCsv").addEventListener("click", exportCsv);
  $("expPng").addEventListener("click", exportPng);
  ["mRev", "mDay", "mMultR", "mMultM"].forEach(function (id) { $(id).addEventListener("input", renderAll); });
  ["incOver", "incRev", "incOt"].forEach(function (id) { $(id).addEventListener("change", renderAll); });
  document.querySelectorAll("#symTable th.sortable").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-k");
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === "symbol" ? 1 : -1; }
      if (lastStats) renderSymbolTable(lastStats);
    });
  });
  document.querySelectorAll(".langsw button").forEach(function (b) {
    b.addEventListener("click", function () { var l = b.getAttribute("data-lang"); saveLang(l); applyLang(l); });
  });
  window.addEventListener("storage", function (e) { if (e.key === LANG_KEY) applyLang(readLang()); });
  window.addEventListener("pageshow", function () { var l = readLang(); if (l !== lang) applyLang(l); });
  applyLang(readLang());

  window.PRReviewUI = { loadSample: loadSample, addText: function (n, x) { addText(n, x, false); renderAll(); }, state: function () { return { files: files.length, stats: lastStats, mirror: lastMirror }; } };
})();
