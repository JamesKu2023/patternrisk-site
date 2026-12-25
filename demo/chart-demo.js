/**
 * PatternRisk landing-page candlestick demo (TradingView Lightweight Charts).
 * Educational synthetic data only. No runtime market API.
 */
(function () {
  "use strict";

  var LANG_KEY = "patternrisk_lang";
  var DATA = window.PatternRiskDemoData;
  var LWC = window.LightweightCharts;
  if (!DATA || !LWC) return;

  var root = document.getElementById("chart-demo");
  if (!root) return;

  var els = {
    chart: document.getElementById("pr-chart"),
    legend: document.getElementById("pr-legend"),
    ohlc: document.getElementById("pr-ohlc"),
    hint: document.getElementById("pr-chart-hint"),
    buttons: root.querySelectorAll("[data-template]")
  };

  var state = {
    templateId: "hs-top",
    lang: readLang(),
    chart: null,
    candleSeries: null,
    volumeSeries: null,
    markersApi: null,
    priceLines: [],
    tpl: null
  };

  var I18N = {
    en: {
      ls: "LS",
      head: "H",
      rs: "RS",
      entry: "Entry",
      neck: "Neckline / Entry",
      neckShort: "Neck / Entry",
      stop: "Native stop",
      stopShort: "Stop",
      liq: "Est. liquidation",
      liqShort: "Liq ≥1.25×",
      tp1: "TP1 50%",
      tp2: "TP2 30%",
      tp3: "TP3 10%",
      runner: "Runner 10%",
      lsFull: "Left Shoulder (LS)",
      headFull: "Head (H)",
      rsFull: "Right Shoulder (RS)",
      buffer: "Stop-to-liquidation buffer",
      pass: "PASS ≥ 1.25×",
      hint: "Drag to pan · scroll or pinch to zoom · hover for OHLC",
      ohlcIdle: "Hover the chart to inspect OHLC",
      vol: "Vol",
      short: "Short template",
      long: "Long template"
    },
    zh: {
      ls: "左肩",
      head: "头",
      rs: "右肩",
      entry: "入场",
      neck: "颈线 / 入场",
      neckShort: "颈线/入场",
      stop: "原生止损",
      stopShort: "止损",
      liq: "预估强平",
      liqShort: "强平≥1.25×",
      tp1: "止盈1 50%",
      tp2: "止盈2 30%",
      tp3: "止盈3 10%",
      runner: "奔跑仓 10%",
      lsFull: "左肩 (LS)",
      headFull: "头部 (H)",
      rsFull: "右肩 (RS)",
      buffer: "止损至强平缓冲",
      pass: "通过 ≥ 1.25×",
      hint: "拖动平移 · 滚轮或双指缩放 · 悬停查看 OHLC",
      ohlcIdle: "将指针移到图表上查看 OHLC",
      vol: "量",
      short: "做空模板",
      long: "做多模板"
    }
  };

  function readLang() {
    try {
      return localStorage.getItem(LANG_KEY) === "zh" ? "zh" : "en";
    } catch (e) {
      return "en";
    }
  }

  function t(key) {
    var pack = I18N[state.lang] || I18N.en;
    return pack[key] != null ? pack[key] : I18N.en[key];
  }

  function fmt(n) {
    return Number(n).toFixed(2);
  }

  function fmtVol(n) {
    return Math.round(n).toLocaleString(state.lang === "zh" ? "zh-CN" : "en-US");
  }

  function isNarrow() {
    return window.matchMedia("(max-width: 640px)").matches;
  }

  function chartHeight() {
    return isNarrow() ? 360 : 440;
  }

  function destroyChart() {
    if (state.chart) {
      state.chart.remove();
      state.chart = null;
    }
    state.candleSeries = null;
    state.volumeSeries = null;
    state.markersApi = null;
    state.priceLines = [];
    if (els.chart) els.chart.innerHTML = "";
  }

  function addLine(price, color, title, style, width, axisLabel) {
    var line = state.candleSeries.createPriceLine({
      price: price,
      color: color,
      lineWidth: width || 1,
      lineStyle: style,
      axisLabelVisible: axisLabel !== false,
      title: title
    });
    state.priceLines.push(line);
  }

  function renderLegend(tpl) {
    if (!els.legend) return;
    var lv = tpl.levels;
    var rows = [
      { k: "lsFull", v: lv.ls, c: "#fbbf24" },
      { k: "headFull", v: lv.head, c: "#f472b6" },
      { k: "rsFull", v: lv.rs, c: "#fbbf24" },
      { k: "neck", v: lv.neckline, c: "#60a5fa" },
      { k: "stop", v: lv.stop, c: "#f87171" },
      { k: "liq", v: lv.liq, c: "#fb7185" },
      { k: "tp1", v: lv.tp1, c: "#34d399" },
      { k: "tp2", v: lv.tp2, c: "#34d399" },
      { k: "tp3", v: lv.tp3, c: "#34d399" },
      { k: "runner", v: lv.runner, c: "#6ee7b7" }
    ];
    var html = rows
      .map(function (r) {
        return (
          '<div class="pr-leg"><i style="background:' +
          r.c +
          '"></i><span>' +
          t(r.k) +
          "</span><b>" +
          fmt(r.v) +
          "</b></div>"
        );
      })
      .join("");
    html +=
      '<div class="pr-leg buf"><i style="background:#60a5fa"></i><span>' +
      t("buffer") +
      "</span><b>" +
      tpl.buffer.toFixed(2) +
      "× · " +
      t("pass") +
      "</b></div>";
    els.legend.innerHTML = html;
  }

  function setOhlc(bar) {
    if (!els.ohlc) return;
    if (!bar) {
      els.ohlc.textContent = t("ohlcIdle");
      return;
    }
    var dir = bar.close >= bar.open ? "up" : "dn";
    els.ohlc.innerHTML =
      '<span class="' +
      dir +
      '">O ' +
      fmt(bar.open) +
      "</span> <span>H " +
      fmt(bar.high) +
      "</span> <span>L " +
      fmt(bar.low) +
      "</span> <span class=\"" +
      dir +
      '">C ' +
      fmt(bar.close) +
      "</span> <span>" +
      t("vol") +
      " " +
      fmtVol(bar.volume) +
      "</span>";
  }

  function markerList(tpl) {
    var short = tpl.side === "short";
    return tpl.markers.map(function (m) {
      var above = short ? m.key !== "entry" : m.key === "entry";
      var color = m.key === "head" ? "#f472b6" : m.key === "entry" ? "#60a5fa" : "#fbbf24";
      var shape = m.key === "entry" ? (short ? "arrowDown" : "arrowUp") : "circle";
      var label = m.key === "ls" ? t("ls") : m.key === "head" ? t("head") : m.key === "rs" ? t("rs") : t("entry");
      return {
        time: m.time,
        position: above ? "aboveBar" : "belowBar",
        color: color,
        shape: shape,
        text: label
      };
    });
  }

  function renderChart() {
    destroyChart();
    var tpl = DATA.getTemplate(state.templateId);
    state.tpl = tpl;
    var height = chartHeight();
    els.chart.style.height = height + "px";

    var chart = LWC.createChart(els.chart, {
      width: els.chart.clientWidth || root.clientWidth,
      height: height,
      layout: {
        background: { type: "solid", color: "#0f1522" },
        textColor: "#9aa8bd",
        fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,"PingFang SC","Microsoft YaHei",sans-serif',
        attributionLogo: true
      },
      grid: {
        vertLines: { color: "rgba(31,42,61,.85)" },
        horzLines: { color: "rgba(31,42,61,.85)" }
      },
      crosshair: {
        mode: LWC.CrosshairMode.Normal,
        vertLine: { color: "rgba(154,168,189,.45)", labelBackgroundColor: "#1f2a3d" },
        horzLine: { color: "rgba(154,168,189,.45)", labelBackgroundColor: "#1f2a3d" }
      },
      rightPriceScale: { borderColor: "#1f2a3d" },
      timeScale: {
        borderColor: "#1f2a3d",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    });

    var candles = chart.addSeries(LWC.CandlestickSeries, {
      upColor: "#34d399",
      downColor: "#f87171",
      wickUpColor: "#34d399",
      wickDownColor: "#f87171",
      borderVisible: false,
      priceLineVisible: false,
      lastValueVisible: true
    });
    candles.setData(
      tpl.candles.map(function (c) {
        return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close };
      })
    );

    var volume = chart.addSeries(LWC.HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volume.setData(
      tpl.candles.map(function (c) {
        return {
          time: c.time,
          value: c.volume,
          color: c.close >= c.open ? "rgba(52,211,153,.35)" : "rgba(248,113,113,.35)"
        };
      })
    );

    state.chart = chart;
    state.candleSeries = candles;
    state.volumeSeries = volume;
    state.markersApi = LWC.createSeriesMarkers(candles, markerList(tpl));

    var LS = LWC.LineStyle;
    var narrow = isNarrow();
    addLine(tpl.levels.neckline, "#60a5fa", t(narrow ? "neckShort" : "neck"), LS.Dashed, 2, true);
    addLine(tpl.levels.stop, "#f87171", t(narrow ? "stopShort" : "stop"), LS.Solid, 2, true);
    addLine(tpl.levels.liq, "#fb7185", t(narrow ? "liqShort" : "liq"), LS.SparseDotted, 1, true);
    addLine(tpl.levels.tp1, "#34d399", t("tp1"), LS.Dashed, 1, true);
    addLine(tpl.levels.tp2, "#34d399", t("tp2"), LS.Dashed, 1, !narrow);
    addLine(tpl.levels.tp3, "#34d399", t("tp3"), LS.Dashed, 1, !narrow);
    addLine(tpl.levels.runner, "#6ee7b7", t("runner"), LS.Dotted, 1, !narrow);

    chart.timeScale().fitContent();
    renderLegend(tpl);
    setOhlc(tpl.candles[tpl.candles.length - 1]);
    if (els.hint) els.hint.textContent = t("hint");

    var byTime = {};
    tpl.candles.forEach(function (c) {
      byTime[c.time] = c;
    });
    chart.subscribeCrosshairMove(function (param) {
      if (!param || param.time == null || !param.seriesData || !param.seriesData.get(candles)) {
        setOhlc(tpl.candles[tpl.candles.length - 1]);
        return;
      }
      setOhlc(byTime[param.time] || param.seriesData.get(candles));
    });
  }

  function setTemplate(id) {
    state.templateId = id === "ihs-bottom" ? "ihs-bottom" : "hs-top";
    els.buttons.forEach(function (b) {
      var on = b.getAttribute("data-template") === state.templateId;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.classList.toggle("on", on);
    });
    renderChart();
  }

  function onLang(lang) {
    state.lang = lang === "zh" ? "zh" : "en";
    renderChart();
  }

  els.buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      setTemplate(b.getAttribute("data-template"));
    });
  });

  window.addEventListener("patternrisk:lang", function (e) {
    onLang(e.detail);
  });
  window.addEventListener("storage", function (e) {
    if (e.key === LANG_KEY) onLang(readLang());
  });

  var resizeTimer = 0;
  function onResize() {
    if (!state.chart || !els.chart) return;
    var h = chartHeight();
    els.chart.style.height = h + "px";
    state.chart.applyOptions({ width: els.chart.clientWidth, height: h });
  }
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(onResize, 80);
  });
  if (window.ResizeObserver) {
    new ResizeObserver(onResize).observe(els.chart);
  }

  setTemplate("hs-top");
})();
