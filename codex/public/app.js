const form = document.querySelector("#backtest-form");
const fileInput = document.querySelector("#csv-file");
const symbolInput = document.querySelector("#symbol");
const submitButton = document.querySelector("#submit-button");
const statusText = document.querySelector("#status-text");
const emptyState = document.querySelector("#empty-state");
const resultShell = document.querySelector("#result-shell");
const fileName = document.querySelector("#file-name");
const fileMeta = document.querySelector("#file-meta");
const filePreview = document.querySelector("#file-preview");

const signalPill = document.querySelector("#signal-pill");
const confidenceText = document.querySelector("#confidence-text");
const generatedAt = document.querySelector("#generated-at");
const narrativeText = document.querySelector("#narrative-text");
const signalSummary = document.querySelector("#signal-summary");
const signalReasons = document.querySelector("#signal-reasons");
const signalBlockers = document.querySelector("#signal-blockers");
const dataHealth = document.querySelector("#data-health");
const columnTags = document.querySelector("#column-tags");
const metricsGrid = document.querySelector("#metrics-grid");
const engineNotes = document.querySelector("#engine-notes");
const settingsUsed = document.querySelector("#settings-used");
const tradesBody = document.querySelector("#trades-body");
const priceChart = document.querySelector("#price-chart");
const equityChart = document.querySelector("#equity-chart");

function getSettings() {
  return {
    allowShorts: document.querySelector("#allow-shorts").checked,
    atrPeriod: Number(document.querySelector("#atr-period").value),
    atrStopMultiplier: Number(document.querySelector("#atr-stop-multiplier").value),
    breakEvenAfterR: Number(document.querySelector("#break-even-after-r").value),
    emaFastPeriod: Number(document.querySelector("#ema-fast").value),
    emaSlowPeriod: Number(document.querySelector("#ema-slow").value),
    initialCapital: Number(document.querySelector("#initial-capital").value),
    maxExposurePct: Number(document.querySelector("#max-exposure").value),
    minHoldBars: Number(document.querySelector("#min-hold-bars").value),
    minVolumeRatio: Number(document.querySelector("#min-volume-ratio").value),
    openingRangeBars: Number(document.querySelector("#opening-range-bars").value),
    riskPerTradePct: Number(document.querySelector("#risk-per-trade").value),
    riskRewardRatio: Number(document.querySelector("#risk-reward").value),
    volumeLookback: Number(document.querySelector("#volume-lookback").value),
  };
}

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function formatCompactNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

function formatPercent(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return `${formatNumber(value, digits)}%`;
}

function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    style: "currency",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function clearElement(element) {
  element.replaceChildren();
}

function populateList(element, items) {
  clearElement(element);

  const values = items && items.length ? items : ["None"];

  values.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    element.appendChild(li);
  });
}

function showError(message) {
  emptyState.hidden = false;
  resultShell.hidden = true;
  clearElement(emptyState);

  const title = document.createElement("h3");
  const detail = document.createElement("p");
  title.textContent = "Backtest failed";
  detail.textContent = message;
  emptyState.append(title, detail);
}

function showInitialState() {
  emptyState.hidden = false;
  resultShell.hidden = true;
  clearElement(emptyState);

  const title = document.createElement("h3");
  const detail = document.createElement("p");
  title.textContent = "Results will appear here";
  detail.textContent =
    "The dashboard will show the latest signal, backtest performance, price context, and trade history.";
  emptyState.append(title, detail);
}

function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected CSV file."));
    reader.readAsText(file);
  });
}

function setSignal(direction) {
  signalPill.textContent = direction;
  signalPill.className = "signal-pill";

  if (direction === "BUY") {
    signalPill.classList.add("buy");
  } else if (direction === "SELL") {
    signalPill.classList.add("sell");
  } else {
    signalPill.classList.add("watch");
  }
}

function renderMetrics(metrics) {
  clearElement(metricsGrid);

  const cards = [
    { label: "Net PnL", value: formatMoney(metrics.netPnL), tone: metrics.netPnL >= 0 ? "positive" : "negative" },
    { label: "Total Return", value: formatPercent(metrics.totalReturnPct), tone: metrics.totalReturnPct >= 0 ? "positive" : "negative" },
    { label: "Win Rate", value: formatPercent(metrics.winRatePct) },
    { label: "Total Trades", value: formatCompactNumber(metrics.totalTrades), tone: "" },
    { label: "Profit Factor", value: formatNumber(metrics.profitFactor) },
    { label: "Max Drawdown", value: formatPercent(metrics.maxDrawdownPct), tone: "negative" },
    { label: "Average R", value: formatNumber(metrics.avgRMultiple) },
    { label: "Final Equity", value: formatMoney(metrics.finalEquity), tone: metrics.netPnL >= 0 ? "positive" : "negative" },
  ];

  cards.forEach((card) => {
    const article = document.createElement("article");
    article.className = `metric-card ${card.tone || ""}`.trim();

    const label = document.createElement("span");
    const value = document.createElement("strong");
    label.textContent = card.label;
    value.textContent = card.value;

    article.append(label, value);
    metricsGrid.appendChild(article);
  });
}

function renderColumnTags(detectedColumns) {
  clearElement(columnTags);

  Object.entries(detectedColumns || {}).forEach(([key, value]) => {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = `${key}: ${value}`;
    columnTags.appendChild(tag);
  });
}

function renderSettings(settings) {
  const lines = [
    `Opening range bars: ${settings.openingRangeBars}`,
    `EMA fast / slow: ${settings.emaFastPeriod} / ${settings.emaSlowPeriod}`,
    `ATR period: ${settings.atrPeriod}`,
    `Volume lookback: ${settings.volumeLookback}`,
    `Min volume ratio: ${formatNumber(settings.minVolumeRatio)}`,
    `Risk / reward: ${formatNumber(settings.riskRewardRatio)}`,
    `Risk per trade: ${formatPercent(settings.riskPerTradePct)}`,
    `ATR stop multiplier: ${formatNumber(settings.atrStopMultiplier)}`,
    `Break-even after R: ${formatNumber(settings.breakEvenAfterR)}`,
    `Min hold bars: ${settings.minHoldBars}`,
    `Max exposure: ${formatPercent(settings.maxExposurePct)}`,
    `Shorts enabled: ${settings.allowShorts ? "Yes" : "No"}`,
  ];

  populateList(settingsUsed, lines);
}

function renderDataHealth(dataInfo) {
  populateList(dataHealth, [
    `Rows read: ${formatCompactNumber(dataInfo.rowsRead)}`,
    `Bars parsed: ${formatCompactNumber(dataInfo.barsParsed)}`,
    `Sessions: ${formatCompactNumber(dataInfo.sessions)}`,
    `First bar: ${dataInfo.firstBar}`,
    `Last bar: ${dataInfo.lastBar}`,
    `Volume column detected: ${dataInfo.volumeAvailable ? "Yes" : "No"}`,
  ]);
}

function renderTradeTable(trades) {
  clearElement(tradesBody);

  if (!trades || !trades.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 9;
    cell.textContent = "No trades were generated for the selected dataset and parameters.";
    row.appendChild(cell);
    tradesBody.appendChild(row);
    return;
  }

  trades.forEach((trade) => {
    const row = document.createElement("tr");
    const values = [
      trade.side,
      trade.entryTime,
      trade.exitTime,
      formatNumber(trade.entryPrice, 4),
      formatNumber(trade.exitPrice, 4),
      formatCompactNumber(trade.shares),
      formatMoney(trade.pnl),
      formatNumber(trade.rMultiple),
      formatReasonLabel(trade.exitReason),
    ];

    values.forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;

      if (index === 6) {
        cell.className = trade.pnl >= 0 ? "positive" : "negative";
      }

      row.appendChild(cell);
    });

    tradesBody.appendChild(row);
  });
}

function formatReasonLabel(value) {
  const labels = {
    "session-close": "Session close",
    "stop-first-on-same-bar": "Stop first on same bar",
    "stop-loss": "Stop loss",
    "take-profit": "Take profit",
    "trend-exit": "Trend exit",
  };

  return labels[value] || value || "-";
}

function createSvgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, String(value));
  });
  return element;
}

function makeLinePath(points, width, height, padding, values) {
  const usableWidth = width - padding.left - padding.right;
  const usableHeight = height - padding.top - padding.bottom;
  const numericValues = values.filter((value) => value !== null && value !== undefined);

  if (!numericValues.length) {
    return "";
  }

  let minimum = Math.min(...numericValues);
  let maximum = Math.max(...numericValues);

  if (minimum === maximum) {
    minimum -= 1;
    maximum += 1;
  }

  let path = "";
  let hasStarted = false;

  points.forEach((point, index) => {
    if (point === null || point === undefined) {
      hasStarted = false;
      return;
    }

    const x = padding.left + (usableWidth * index) / Math.max(points.length - 1, 1);
    const normalized = (point - minimum) / (maximum - minimum);
    const y = padding.top + usableHeight - normalized * usableHeight;
    path += `${hasStarted ? " L" : "M"} ${x} ${y}`;
    hasStarted = true;
  });

  return { maximum, minimum, path };
}

function getYScale(values, height, padding) {
  const usableHeight = height - padding.top - padding.bottom;
  const filtered = values.filter((value) => value !== null && value !== undefined);
  let minimum = Math.min(...filtered);
  let maximum = Math.max(...filtered);

  if (!filtered.length) {
    minimum = 0;
    maximum = 1;
  } else if (minimum === maximum) {
    minimum -= 1;
    maximum += 1;
  }

  return {
    minimum,
    maximum,
    toY(value) {
      const normalized = (value - minimum) / (maximum - minimum);
      return padding.top + usableHeight - normalized * usableHeight;
    },
  };
}

function renderLineChart(container, config) {
  clearElement(container);

  const { markers = [], points, series, titleLeft, titleRight } = config;

  if (!points || !points.length) {
    const empty = document.createElement("p");
    empty.textContent = "Not enough data to render this chart.";
    container.appendChild(empty);
    return;
  }

  const width = 760;
  const height = 300;
  const padding = { top: 20, right: 20, bottom: 36, left: 48 };
  const allValues = [];

  series.forEach((line) => {
    points.forEach((point) => {
      const value = point[line.key];
      if (value !== null && value !== undefined) {
        allValues.push(value);
      }
    });
  });

  const scale = getYScale(allValues, height, padding);
  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": config.ariaLabel,
  });

  for (let step = 0; step <= 4; step += 1) {
    const y = padding.top + ((height - padding.top - padding.bottom) * step) / 4;
    svg.appendChild(
      createSvgElement("line", {
        x1: padding.left,
        x2: width - padding.right,
        y1: y,
        y2: y,
        stroke: "rgba(255,255,255,0.08)",
        "stroke-width": 1,
      }),
    );
  }

  series.forEach((line) => {
    const values = points.map((point) => point[line.key]);
    const shape = makeLinePath(values, width, height, padding, allValues);

    if (!shape || !shape.path) {
      return;
    }

    svg.appendChild(
      createSvgElement("path", {
        d: shape.path,
        fill: "none",
        stroke: line.color,
        "stroke-width": line.width || 2,
        "stroke-dasharray": line.dash || "",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  });

  markers.forEach((marker) => {
    if (marker.entryIndex !== null && marker.entryIndex !== undefined) {
      const x =
        padding.left +
        ((width - padding.left - padding.right) * marker.entryIndex) /
          Math.max(points.length - 1, 1);
      const y = scale.toY(marker.entryPrice);
      svg.appendChild(
        createSvgElement("circle", {
          cx: x,
          cy: y,
          fill: marker.side === "LONG" ? "#2be0a7" : "#ff8964",
          r: 4,
        }),
      );
    }

    if (marker.exitIndex !== null && marker.exitIndex !== undefined) {
      const x =
        padding.left +
        ((width - padding.left - padding.right) * marker.exitIndex) /
          Math.max(points.length - 1, 1);
      const y = scale.toY(marker.exitPrice);
      svg.appendChild(
        createSvgElement("circle", {
          cx: x,
          cy: y,
          fill: marker.pnl >= 0 ? "#7be8df" : "#efc053",
          r: 3,
        }),
      );
    }
  });

  const leftLabel = document.createElement("div");
  leftLabel.className = "legend-item";
  leftLabel.textContent = titleLeft;

  const rightLabel = document.createElement("div");
  rightLabel.className = "legend-item";
  rightLabel.textContent = titleRight;

  const footer = document.createElement("div");
  footer.className = "chart-legend";

  series.forEach((line) => {
    const item = document.createElement("div");
    item.className = "legend-item";
    const swatch = document.createElement("span");
    const text = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.background = line.color;
    text.textContent = line.label;
    item.append(swatch, text);
    footer.appendChild(item);
  });

  footer.append(leftLabel, rightLabel);
  container.append(svg, footer);
}

function renderPriceChartData(chartData) {
  renderLineChart(priceChart, {
    ariaLabel: "Price context chart",
    markers: chartData.tradeMarkers,
    points: chartData.priceSeries,
    series: [
      { key: "close", label: "Close", color: "#eef8f5", width: 2.4 },
      { key: "vwap", label: "VWAP", color: "#7be8df", width: 2 },
      { key: "emaFast", label: "EMA Fast", color: "#2be0a7", width: 1.8 },
      { key: "emaSlow", label: "EMA Slow", color: "#ff8964", width: 1.8 },
      { key: "orHigh", label: "OR High", color: "#efc053", width: 1.4, dash: "5 5" },
      { key: "orLow", label: "OR Low", color: "#c58dff", width: 1.4, dash: "5 5" },
    ],
    titleLeft: chartData.priceSeries[0]?.label || "",
    titleRight: chartData.priceSeries[chartData.priceSeries.length - 1]?.label || "",
  });
}

function renderEquityChartData(points) {
  const normalized = points.map((point) => ({ equity: point.equity }));

  renderLineChart(equityChart, {
    ariaLabel: "Equity curve",
    points: normalized,
    series: [{ key: "equity", label: "Equity", color: "#7be8df", width: 2.4 }],
    titleLeft: points[0]?.label || "Start",
    titleRight: points[points.length - 1]?.label || "Latest",
  });
}

function renderSignal(latestSignal) {
  setSignal(latestSignal.direction);
  confidenceText.textContent = formatPercent(latestSignal.confidence, 0);
  const details = [`Bias: ${latestSignal.bias}`];

  if (latestSignal.entryPrice !== null && latestSignal.entryPrice !== undefined) {
    details.push(`Entry: ${formatNumber(latestSignal.entryPrice, 4)}`);
  }

  if (latestSignal.stopPrice !== null && latestSignal.stopPrice !== undefined) {
    details.push(`Stop: ${formatNumber(latestSignal.stopPrice, 4)}`);
  }

  if (latestSignal.targetPrice !== null && latestSignal.targetPrice !== undefined) {
    details.push(`Target: ${formatNumber(latestSignal.targetPrice, 4)}`);
  }

  signalSummary.textContent = `${latestSignal.summary} ${details.join(" · ")}`;
  populateList(signalReasons, latestSignal.reasons);
  populateList(signalBlockers, latestSignal.blockers);
}

function renderResult(payload) {
  emptyState.hidden = true;
  resultShell.hidden = false;
  statusText.textContent = `${payload.strategy.name} ready`;
  generatedAt.textContent = formatDateTime(payload.generatedAt);
  narrativeText.textContent = payload.narrative;

  renderSignal(payload.latestSignal);
  renderMetrics(payload.metrics);
  renderDataHealth(payload.dataInfo);
  renderColumnTags(payload.dataInfo.detectedColumns);
  populateList(engineNotes, payload.notes);
  renderSettings(payload.settings);
  renderTradeTable(payload.trades);
  renderPriceChartData(payload.charts);
  renderEquityChartData(payload.charts.equitySeries);
}

async function updatePreview(file) {
  if (!file) {
    fileName.textContent = "No file selected";
    fileMeta.textContent = "Choose a CSV to inspect its structure and run the strategy.";
    filePreview.textContent =
      "timestamp,open,high,low,close,volume\n2026-01-02 09:30:00,220.12,221.08,219.84,220.95,845120";
    return;
  }

  const text = await readFileText(file);
  const lines = text.split(/\r?\n/).slice(0, 6).join("\n");
  fileName.textContent = file.name;
  fileMeta.textContent = `${formatCompactNumber(file.size)} bytes`;
  filePreview.textContent = lines || "File is empty.";
}

fileInput.addEventListener("change", async () => {
  const [file] = fileInput.files || [];

  try {
    await updatePreview(file);
    showInitialState();
    statusText.textContent = file ? "CSV loaded, waiting to run" : "Waiting for CSV upload";
  } catch (error) {
    showError(error.message || "Could not preview this file.");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const [file] = fileInput.files || [];

  if (!file) {
    showError("Please choose a CSV file before running the backtest.");
    statusText.textContent = "Missing CSV file";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Running...";
  statusText.textContent = "Uploading CSV and running the strategy";

  try {
    const csvText = await readFileText(file);
    const response = await fetch("/api/backtest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        csvText,
        settings: getSettings(),
        symbol: symbolInput.value,
      }),
    });

    const payload = await response.json();

    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "Backtest request failed.");
    }

    renderResult(payload);
    statusText.textContent = "Backtest complete";
  } catch (error) {
    showError(error.message || "An unknown error occurred.");
    statusText.textContent = "Backtest failed";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Run Backtest";
  }
});

showInitialState();
