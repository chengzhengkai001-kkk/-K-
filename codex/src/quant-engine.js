const DEFAULT_SETTINGS = {
  strategy: "orb_vwap",
  openingRangeBars: 5,
  emaFastPeriod: 9,
  emaSlowPeriod: 20,
  atrPeriod: 14,
  volumeLookback: 20,
  minVolumeRatio: 1.5,
  riskRewardRatio: 2,
  riskPerTradePct: 1,
  maxExposurePct: 100,
  atrStopMultiplier: 1,
  breakEvenAfterR: 1,
  minHoldBars: 3,
  initialCapital: 100000,
  allowShorts: true,
};

const REQUIRED_COLUMNS = ["open", "high", "low", "close"];

const COLUMN_ALIASES = {
  timestamp: ["timestamp", "datetime", "datestamp", "dateandtime"],
  date: ["date", "tradedate", "day", "sessiondate"],
  time: ["time", "tradetime", "sessiontime"],
  open: ["open", "o"],
  high: ["high", "h"],
  low: ["low", "l"],
  close: ["close", "c", "last", "settle"],
  volume: ["volume", "vol", "v", "sharevolume", "totalvolume"],
};

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function safeDivide(numerator, denominator) {
  if (!denominator) {
    return 0;
  }

  return numerator / denominator;
}

function average(values) {
  if (!values.length) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values) {
  if (values.length <= 1) {
    return 0;
  }

  const mean = average(values);
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\ufeff/, "")
    .replace(/[^a-z0-9]/g, "");
}

function parseCsvRow(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"') {
      if (inQuotes && nextCharacter === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === "," && !inQuotes) {
      fields.push(current);
      current = "";
      continue;
    }

    current += character;
  }

  fields.push(current);
  return fields.map((field) => field.trim());
}

function detectColumns(headers) {
  const normalizedHeaders = headers.map(normalizeHeader);
  const columns = {};

  for (const [canonicalName, aliases] of Object.entries(COLUMN_ALIASES)) {
    const columnIndex = normalizedHeaders.findIndex((header) => aliases.includes(header));

    if (columnIndex !== -1) {
      columns[canonicalName] = {
        index: columnIndex,
        header: headers[columnIndex],
      };
    }
  }

  for (const requiredColumn of REQUIRED_COLUMNS) {
    if (!columns[requiredColumn]) {
      throw new Error(
        `Missing required column "${requiredColumn}". Expected headers like timestamp/open/high/low/close/volume.`,
      );
    }
  }

  if (!columns.timestamp && !(columns.date && columns.time) && !columns.date) {
    throw new Error(
      'Missing time information. Provide either "timestamp" or both "date" and "time".',
    );
  }

  return columns;
}

function parseNumeric(value) {
  if (value === null || value === undefined || value === "") {
    return NaN;
  }

  const normalized = String(value).replace(/,/g, "").trim();
  return Number.parseFloat(normalized);
}

function timestampFromParts(timestampText, dateText, timeText) {
  if (timestampText) {
    const numeric = Number(timestampText);

    if (Number.isFinite(numeric) && String(timestampText).trim() !== "") {
      if (String(timestampText).trim().length === 10) {
        return numeric * 1000;
      }

      if (String(timestampText).trim().length === 13) {
        return numeric;
      }
    }
  }

  let candidate = "";

  if (timestampText) {
    candidate = String(timestampText).trim();
  } else if (dateText && timeText) {
    candidate = `${String(dateText).trim()} ${String(timeText).trim()}`;
  } else if (dateText) {
    candidate = String(dateText).trim();
  }

  if (!candidate) {
    return NaN;
  }

  let sanitized = candidate.replace(/\//g, "-");

  if (/^\d{4}-\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2}/.test(sanitized)) {
    sanitized = sanitized.replace(/\s+/, "T");
  }

  return Date.parse(sanitized);
}

function deriveSessionKey(rawTimestamp, rawDate, timestampMs) {
  if (rawDate) {
    const normalizedDate = String(rawDate).trim().replace(/\//g, "-");
    const dateMatch = normalizedDate.match(/^(\d{4}-\d{1,2}-\d{1,2})/);
    return dateMatch ? dateMatch[1] : normalizedDate;
  }

  const rawString = String(rawTimestamp || "").trim();
  const directMatch = rawString.match(/^(\d{4}[-/]\d{1,2}[-/]\d{1,2})/);

  if (directMatch) {
    return directMatch[1].replace(/\//g, "-");
  }

  if (!Number.isFinite(timestampMs)) {
    return "unknown-session";
  }

  const date = new Date(timestampMs);
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${date.getUTCDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildTimestampLabel(rawTimestamp, rawDate, rawTime, timestampMs) {
  const label = [rawDate, rawTime].filter(Boolean).join(" ").trim() || String(rawTimestamp || "").trim();

  if (label) {
    return label;
  }

  if (!Number.isFinite(timestampMs)) {
    return "Unknown";
  }

  return new Date(timestampMs).toISOString();
}

function sanitizeSettings(input) {
  const source = input && typeof input === "object" ? input : {};

  return {
    strategy: "orb_vwap",
    openingRangeBars: clamp(Number(source.openingRangeBars) || DEFAULT_SETTINGS.openingRangeBars, 3, 30),
    emaFastPeriod: clamp(Number(source.emaFastPeriod) || DEFAULT_SETTINGS.emaFastPeriod, 3, 50),
    emaSlowPeriod: clamp(Number(source.emaSlowPeriod) || DEFAULT_SETTINGS.emaSlowPeriod, 5, 100),
    atrPeriod: clamp(Number(source.atrPeriod) || DEFAULT_SETTINGS.atrPeriod, 5, 50),
    volumeLookback: clamp(Number(source.volumeLookback) || DEFAULT_SETTINGS.volumeLookback, 5, 60),
    minVolumeRatio: clamp(Number(source.minVolumeRatio) || DEFAULT_SETTINGS.minVolumeRatio, 0.5, 5),
    riskRewardRatio: clamp(Number(source.riskRewardRatio) || DEFAULT_SETTINGS.riskRewardRatio, 0.5, 8),
    riskPerTradePct: clamp(Number(source.riskPerTradePct) || DEFAULT_SETTINGS.riskPerTradePct, 0.1, 5),
    maxExposurePct: clamp(Number(source.maxExposurePct) || DEFAULT_SETTINGS.maxExposurePct, 10, 100),
    atrStopMultiplier: clamp(Number(source.atrStopMultiplier) || DEFAULT_SETTINGS.atrStopMultiplier, 0.2, 5),
    breakEvenAfterR: clamp(Number(source.breakEvenAfterR) || DEFAULT_SETTINGS.breakEvenAfterR, 0.2, 5),
    minHoldBars: clamp(Number(source.minHoldBars) || DEFAULT_SETTINGS.minHoldBars, 1, 30),
    initialCapital: clamp(Number(source.initialCapital) || DEFAULT_SETTINGS.initialCapital, 1000, 100000000),
    allowShorts: source.allowShorts === undefined ? true : Boolean(source.allowShorts),
  };
}

function parseCsvBars(csvText) {
  const cleaned = String(csvText || "").replace(/^\ufeff/, "").trim();

  if (!cleaned) {
    throw new Error("CSV file is empty.");
  }

  const rawLines = cleaned.split(/\r?\n/).filter((line) => line.trim());

  if (rawLines.length < 3) {
    throw new Error("CSV needs a header row and at least two data rows.");
  }

  const headers = parseCsvRow(rawLines[0]);
  const columns = detectColumns(headers);
  const rows = [];

  for (let lineIndex = 1; lineIndex < rawLines.length; lineIndex += 1) {
    const values = parseCsvRow(rawLines[lineIndex]);

    if (!values.length || values.every((value) => value === "")) {
      continue;
    }

    const timestampText = columns.timestamp ? values[columns.timestamp.index] : "";
    const dateText = columns.date ? values[columns.date.index] : "";
    const timeText = columns.time ? values[columns.time.index] : "";
    const timestamp = timestampFromParts(timestampText, dateText, timeText);
    const open = parseNumeric(values[columns.open.index]);
    const high = parseNumeric(values[columns.high.index]);
    const low = parseNumeric(values[columns.low.index]);
    const close = parseNumeric(values[columns.close.index]);
    const volume = columns.volume ? parseNumeric(values[columns.volume.index]) : 0;

    if (!Number.isFinite(timestamp)) {
      continue;
    }

    if (![open, high, low, close].every(Number.isFinite)) {
      continue;
    }

    if (high < low) {
      continue;
    }

    rows.push({
      timestamp,
      label: buildTimestampLabel(timestampText, dateText, timeText, timestamp),
      sessionKey: deriveSessionKey(timestampText, dateText, timestamp),
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) ? volume : 0,
    });
  }

  if (rows.length < 30) {
    throw new Error("Parsed fewer than 30 valid bars. Provide a larger minute-level dataset.");
  }

  rows.sort((left, right) => left.timestamp - right.timestamp);

  return {
    bars: rows.map((bar, index) => ({ ...bar, index })),
    metadata: {
      rowsRead: rawLines.length - 1,
      barsParsed: rows.length,
      detectedColumns: Object.fromEntries(
        Object.entries(columns).map(([key, value]) => [key, value.header]),
      ),
      volumeAvailable: Boolean(columns.volume),
    },
  };
}

function updateEma(previous, value, period) {
  if (!Number.isFinite(previous)) {
    return value;
  }

  const multiplier = 2 / (period + 1);
  return value * multiplier + previous * (1 - multiplier);
}

function buildIndicators(bars, settings) {
  const indicators = [];
  const volumeWindow = [];
  let volumeSum = 0;
  let emaFast = NaN;
  let emaSlow = NaN;
  let atr = NaN;
  let previousClose = NaN;
  let currentSession = "";
  let sessionVolume = 0;
  let sessionPriceVolume = 0;
  let sessionBarIndex = -1;
  let openingRangeHigh = -Infinity;
  let openingRangeLow = Infinity;

  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index];
    const isNewSession = bar.sessionKey !== currentSession;

    if (isNewSession) {
      currentSession = bar.sessionKey;
      sessionVolume = 0;
      sessionPriceVolume = 0;
      sessionBarIndex = -1;
      openingRangeHigh = -Infinity;
      openingRangeLow = Infinity;
      previousClose = NaN;
      volumeWindow.length = 0;
      volumeSum = 0;
    }

    sessionBarIndex += 1;

    const weight = bar.volume > 0 ? bar.volume : 1;
    const typicalPrice = (bar.high + bar.low + bar.close) / 3;
    sessionVolume += weight;
    sessionPriceVolume += typicalPrice * weight;

    emaFast = updateEma(emaFast, bar.close, settings.emaFastPeriod);
    emaSlow = updateEma(emaSlow, bar.close, settings.emaSlowPeriod);

    const trueRange =
      !Number.isFinite(previousClose) || isNewSession
        ? bar.high - bar.low
        : Math.max(
            bar.high - bar.low,
            Math.abs(bar.high - previousClose),
            Math.abs(bar.low - previousClose),
          );

    atr = updateEma(atr, trueRange, settings.atrPeriod);

    volumeWindow.push(bar.volume);
    volumeSum += bar.volume;

    if (volumeWindow.length > settings.volumeLookback) {
      volumeSum -= volumeWindow.shift();
    }

    if (sessionBarIndex < settings.openingRangeBars) {
      openingRangeHigh = Math.max(openingRangeHigh, bar.high);
      openingRangeLow = Math.min(openingRangeLow, bar.low);
    }

    const volumeAverage = safeDivide(volumeSum, volumeWindow.length);
    const volumeRatio = bar.volume > 0 && volumeAverage > 0 ? bar.volume / volumeAverage : 1;

    indicators.push({
      atr,
      emaFast,
      emaSlow,
      openingRangeHigh: Number.isFinite(openingRangeHigh) ? openingRangeHigh : bar.high,
      openingRangeLow: Number.isFinite(openingRangeLow) ? openingRangeLow : bar.low,
      openingRangeReady: sessionBarIndex >= settings.openingRangeBars,
      sessionBarIndex,
      volumeAverage,
      volumeRatio,
      vwap: safeDivide(sessionPriceVolume, sessionVolume),
    });

    previousClose = bar.close;
  }

  return indicators;
}

function getEntrySignal(index, bars, indicators, settings) {
  const bar = bars[index];
  const indicator = indicators[index];
  const previousBar = index > 0 ? bars[index - 1] : null;
  const previousIndicator = index > 0 ? indicators[index - 1] : null;

  if (!bar || !indicator || !indicator.openingRangeReady || !previousBar || !previousIndicator) {
    return null;
  }

  if (previousBar.sessionKey !== bar.sessionKey) {
    return null;
  }

  const longBreakout =
    bar.close > indicator.openingRangeHigh &&
    previousBar.close <= previousIndicator.openingRangeHigh;
  const shortBreakdown =
    bar.close < indicator.openingRangeLow &&
    previousBar.close >= previousIndicator.openingRangeLow;
  const fastAboveSlow = indicator.emaFast > indicator.emaSlow;
  const fastBelowSlow = indicator.emaFast < indicator.emaSlow;
  const aboveVwap = bar.close > indicator.vwap;
  const belowVwap = bar.close < indicator.vwap;
  const volumeConfirmed = bar.volume <= 0 || indicator.volumeRatio >= settings.minVolumeRatio;

  if (longBreakout && fastAboveSlow && aboveVwap && volumeConfirmed) {
    const stopCandidate = Math.max(
      indicator.openingRangeLow,
      bar.close - indicator.atr * settings.atrStopMultiplier,
    );
    const stopDistance = bar.close - stopCandidate;

    if (stopDistance > 0) {
      return {
        side: "LONG",
        direction: "BUY",
        reason: "Opening range breakout with VWAP, EMA, and volume confirmation.",
        stopPrice: stopCandidate,
        targetPrice: bar.close + stopDistance * settings.riskRewardRatio,
      };
    }
  }

  if (settings.allowShorts && shortBreakdown && fastBelowSlow && belowVwap && volumeConfirmed) {
    const stopCandidate = Math.min(
      indicator.openingRangeHigh,
      bar.close + indicator.atr * settings.atrStopMultiplier,
    );
    const stopDistance = stopCandidate - bar.close;

    if (stopDistance > 0) {
      return {
        side: "SHORT",
        direction: "SELL",
        reason: "Opening range breakdown with VWAP, EMA, and volume confirmation.",
        stopPrice: stopCandidate,
        targetPrice: bar.close - stopDistance * settings.riskRewardRatio,
      };
    }
  }

  return null;
}

function closePosition(position, exitPrice, exitReason, exitBar, equity) {
  const grossPnL =
    position.side === "LONG"
      ? (exitPrice - position.entryPrice) * position.shares
      : (position.entryPrice - exitPrice) * position.shares;
  const returnPct = safeDivide(grossPnL, position.entryPrice * position.shares) * 100;
  const rMultiple = safeDivide(grossPnL, position.initialRisk * position.shares);

  return {
    barsHeld: exitBar.index - position.entryIndex,
    entryPrice: round(position.entryPrice, 4),
    entryTime: position.entryLabel,
    exitPrice: round(exitPrice, 4),
    exitReason,
    exitTime: exitBar.label,
    pnl: round(grossPnL, 2),
    postTradeEquity: round(equity + grossPnL, 2),
    rMultiple: round(rMultiple, 2),
    returnPct: round(returnPct, 2),
    riskPerShare: round(position.initialRisk, 4),
    sessionKey: position.sessionKey,
    shares: position.shares,
    side: position.side,
    stopPrice: round(position.initialStopPrice, 4),
    targetPrice: round(position.initialTargetPrice, 4),
  };
}

function buildTradeMarkers(trades, visibleBars) {
  const lookup = new Map(visibleBars.map((bar, index) => [bar.label, index]));

  return trades
    .filter((trade) => lookup.has(trade.entryTime) || lookup.has(trade.exitTime))
    .map((trade) => ({
      entryIndex: lookup.has(trade.entryTime) ? lookup.get(trade.entryTime) : null,
      entryPrice: trade.entryPrice,
      exitIndex: lookup.has(trade.exitTime) ? lookup.get(trade.exitTime) : null,
      exitPrice: trade.exitPrice,
      pnl: trade.pnl,
      side: trade.side,
    }));
}

function backtestBars(bars, indicators, settings) {
  const trades = [];
  const equityCurve = [{ label: "Start", equity: round(settings.initialCapital, 2) }];
  let equity = settings.initialCapital;
  let position = null;

  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index];
    const indicator = indicators[index];
    const nextBar = index < bars.length - 1 ? bars[index + 1] : null;
    const isSessionEnd = !nextBar || nextBar.sessionKey !== bar.sessionKey;

    if (position && index > position.entryIndex) {
      const longSide = position.side === "LONG";
      const stopHit = longSide ? bar.low <= position.stopPrice : bar.high >= position.stopPrice;
      const targetHit = longSide ? bar.high >= position.targetPrice : bar.low <= position.targetPrice;

      if (
        settings.breakEvenAfterR > 0 &&
        !position.breakEvenArmed &&
        ((longSide && bar.high >= position.entryPrice + position.initialRisk * settings.breakEvenAfterR) ||
          (!longSide && bar.low <= position.entryPrice - position.initialRisk * settings.breakEvenAfterR))
      ) {
        position.breakEvenArmed = true;
        position.stopPrice = position.entryPrice;
      }

      if (stopHit || targetHit) {
        const exitPrice = stopHit ? position.stopPrice : position.targetPrice;
        const exitReason = stopHit
          ? targetHit
            ? "stop-first-on-same-bar"
            : "stop-loss"
          : "take-profit";
        const trade = closePosition(position, exitPrice, exitReason, bar, equity);
        equity += trade.pnl;
        trades.push(trade);
        equityCurve.push({ label: trade.exitTime, equity: round(equity, 2) });
        position = null;
        continue;
      }

      const trendLost =
        position.side === "LONG"
          ? bar.close < indicator.emaFast && bar.close < indicator.vwap
          : bar.close > indicator.emaFast && bar.close > indicator.vwap;

      if (trendLost && index - position.entryIndex >= settings.minHoldBars) {
        const trade = closePosition(position, bar.close, "trend-exit", bar, equity);
        equity += trade.pnl;
        trades.push(trade);
        equityCurve.push({ label: trade.exitTime, equity: round(equity, 2) });
        position = null;
        continue;
      }

      if (isSessionEnd) {
        const trade = closePosition(position, bar.close, "session-close", bar, equity);
        equity += trade.pnl;
        trades.push(trade);
        equityCurve.push({ label: trade.exitTime, equity: round(equity, 2) });
        position = null;
      }
    }

    if (position) {
      continue;
    }

    if (isSessionEnd) {
      continue;
    }

    const entrySignal = getEntrySignal(index, bars, indicators, settings);

    if (!entrySignal) {
      continue;
    }

    const riskAmount = equity * (settings.riskPerTradePct / 100);
    const stopDistance = Math.abs(bar.close - entrySignal.stopPrice);
    const maxPositionValue = equity * (settings.maxExposurePct / 100);
    const maxSharesByCapital = Math.floor(maxPositionValue / bar.close);
    let shares = Math.floor(riskAmount / stopDistance);

    shares = Math.min(shares, maxSharesByCapital);

    if (!Number.isFinite(shares) || shares < 1 || stopDistance <= 0) {
      continue;
    }

    position = {
      breakEvenArmed: false,
      entryIndex: index,
      entryLabel: bar.label,
      entryPrice: bar.close,
      initialRisk: stopDistance,
      initialStopPrice: entrySignal.stopPrice,
      initialTargetPrice: entrySignal.targetPrice,
      sessionKey: bar.sessionKey,
      shares,
      side: entrySignal.side,
      stopPrice: entrySignal.stopPrice,
      targetPrice: entrySignal.targetPrice,
    };
  }

  const pnlSeries = trades.map((trade) => trade.pnl);
  const wins = trades.filter((trade) => trade.pnl > 0);
  const losses = trades.filter((trade) => trade.pnl <= 0);
  const grossProfit = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLoss = losses.reduce((sum, trade) => sum + trade.pnl, 0);
  let peakEquity = settings.initialCapital;
  let maxDrawdownPct = 0;

  for (const point of equityCurve) {
    peakEquity = Math.max(peakEquity, point.equity);
    const drawdownPct = safeDivide(peakEquity - point.equity, peakEquity) * 100;
    maxDrawdownPct = Math.max(maxDrawdownPct, drawdownPct);
  }

  const expectancy = average(trades.map((trade) => trade.rMultiple));
  const volatility = standardDeviation(pnlSeries);
  const sharpeApprox =
    volatility > 0 ? (average(pnlSeries) / volatility) * Math.sqrt(Math.max(trades.length, 1)) : 0;

  return {
    equityCurve,
    metrics: {
      avgBarsHeld: round(average(trades.map((trade) => trade.barsHeld || 0)), 1),
      avgRMultiple: round(expectancy, 2),
      avgTradePnL: round(average(pnlSeries), 2),
      avgWinner: round(average(wins.map((trade) => trade.pnl)), 2),
      avgLoser: round(average(losses.map((trade) => trade.pnl)), 2),
      finalEquity: round(equity, 2),
      grossLoss: round(grossLoss, 2),
      grossProfit: round(grossProfit, 2),
      maxDrawdownPct: round(maxDrawdownPct, 2),
      netPnL: round(equity - settings.initialCapital, 2),
      profitFactor: round(grossLoss === 0 ? grossProfit : grossProfit / Math.abs(grossLoss), 2),
      sharpeApprox: round(sharpeApprox, 2),
      totalReturnPct: round(safeDivide(equity - settings.initialCapital, settings.initialCapital) * 100, 2),
      totalTrades: trades.length,
      winRatePct: round(safeDivide(wins.length, trades.length) * 100, 2),
    },
    trades,
  };
}

function buildLatestSignal(bars, indicators, settings) {
  const index = bars.length - 1;
  const bar = bars[index];
  const indicator = indicators[index];
  const previousBar = index > 0 ? bars[index - 1] : null;
  const signal = getEntrySignal(index, bars, indicators, settings);

  if (signal) {
    const risk = Math.abs(bar.close - signal.stopPrice);

    return {
      bias: signal.side === "LONG" ? "LONG" : "SHORT",
      confidence: clamp(Math.round(55 + Math.min(indicator.volumeRatio, 3) * 12), 0, 95),
      direction: signal.direction,
      entryPrice: round(bar.close, 4),
      stopPrice: round(signal.stopPrice, 4),
      summary: signal.reason,
      targetPrice: round(signal.targetPrice, 4),
      triggerDistancePct: round(safeDivide(risk, bar.close) * 100, 2),
      reasons: [
        `Close ${signal.direction === "BUY" ? "above" : "below"} the opening range boundary.`,
        `EMA ${settings.emaFastPeriod} and EMA ${settings.emaSlowPeriod} are aligned with the breakout.`,
        `Volume ratio is ${round(indicator.volumeRatio, 2)}x the recent ${settings.volumeLookback}-bar average.`,
        `Price is ${signal.direction === "BUY" ? "above" : "below"} intraday VWAP.`,
      ],
      blockers: [],
    };
  }

  const longVotes = [
    bar.close > indicator.vwap,
    indicator.emaFast > indicator.emaSlow,
    bar.close > indicator.openingRangeHigh * 0.995,
  ].filter(Boolean).length;
  const shortVotes = [
    bar.close < indicator.vwap,
    indicator.emaFast < indicator.emaSlow,
    bar.close < indicator.openingRangeLow * 1.005,
  ].filter(Boolean).length;
  const bias = longVotes > shortVotes ? "LONG" : shortVotes > longVotes ? "SHORT" : "NEUTRAL";
  const blockers = [];

  if (!indicator.openingRangeReady) {
    blockers.push("Opening range is not complete yet.");
  }

  if (bar.volume > 0 && indicator.volumeRatio < settings.minVolumeRatio) {
    blockers.push(
      `Volume ratio is only ${round(indicator.volumeRatio, 2)}x, below the required ${settings.minVolumeRatio}x.`,
    );
  }

  if (previousBar && previousBar.sessionKey !== bar.sessionKey) {
    blockers.push("Current session has just started, so there is not enough context yet.");
  }

  return {
    bias,
    confidence: clamp(35 + Math.max(longVotes, shortVotes) * 12, 0, 80),
    direction: "WATCH",
    entryPrice: round(bar.close, 4),
    stopPrice: null,
    summary: "Bias is present, but the rule set is not printing a fresh entry on the latest bar.",
    targetPrice: null,
    triggerDistancePct: null,
    reasons: [
      `Latest close is ${round(bar.close, 4)} and VWAP is ${round(indicator.vwap, 4)}.`,
      `EMA spread is ${round(indicator.emaFast - indicator.emaSlow, 4)}.`,
      `Opening range is ${round(indicator.openingRangeLow, 4)} to ${round(indicator.openingRangeHigh, 4)}.`,
    ],
    blockers,
  };
}

function buildCharts(bars, indicators, trades) {
  const visibleBars = bars.slice(-240);
  const startIndex = bars.length - visibleBars.length;

  return {
    priceSeries: visibleBars.map((bar, offset) => {
      const indicator = indicators[startIndex + offset];

      return {
        close: round(bar.close, 4),
        emaFast: round(indicator.emaFast, 4),
        emaSlow: round(indicator.emaSlow, 4),
        label: bar.label,
        orHigh: indicator.openingRangeReady ? round(indicator.openingRangeHigh, 4) : null,
        orLow: indicator.openingRangeReady ? round(indicator.openingRangeLow, 4) : null,
        vwap: round(indicator.vwap, 4),
      };
    }),
    tradeMarkers: buildTradeMarkers(trades, visibleBars),
  };
}

function buildNarrative(symbol, metrics, latestSignal, dataInfo) {
  const prefix = symbol ? `${symbol} ` : "";

  if (metrics.totalTrades === 0) {
    return `${prefix}parsed ${dataInfo.barsParsed} minute bars, but the current rule set did not fire any trades. Try loosening the volume filter or widening the sample period.`;
  }

  return `${prefix}ran ${metrics.totalTrades} trades across ${dataInfo.sessions} sessions. Win rate was ${metrics.winRatePct}%, net PnL was ${metrics.netPnL}, and the latest signal is ${latestSignal.direction} with ${latestSignal.bias.toLowerCase()} bias.`;
}

export function runBacktestFromCsv({ csvText, settings, symbol = "" }) {
  const sanitizedSettings = sanitizeSettings(settings);
  const { bars, metadata } = parseCsvBars(csvText);
  const indicators = buildIndicators(bars, sanitizedSettings);
  const { metrics, trades, equityCurve } = backtestBars(bars, indicators, sanitizedSettings);
  const latestSignal = buildLatestSignal(bars, indicators, sanitizedSettings);
  const sessions = new Set(bars.map((bar) => bar.sessionKey)).size;
  const dataInfo = {
    ...metadata,
    firstBar: bars[0].label,
    lastBar: bars[bars.length - 1].label,
    sessions,
    volumeAvailable: metadata.volumeAvailable && bars.some((bar) => bar.volume > 0),
  };

  return {
    charts: {
      ...buildCharts(bars, indicators, trades),
      equitySeries: equityCurve,
    },
    dataInfo,
    latestSignal,
    narrative: buildNarrative(symbol, metrics, latestSignal, dataInfo),
    notes: [
      "Rules use minute OHLCV data, not screenshots.",
      "Entries occur at the close of the trigger bar.",
      "If both stop and target touch on the same bar, the backtest assumes the stop is hit first.",
      "Open positions are closed by stop, target, trend exit, or session close.",
    ],
    settings: sanitizedSettings,
    strategy: {
      id: "orb_vwap",
      name: "Opening Range Breakout + VWAP + EMA + Volume",
    },
    symbol,
    trades: trades.slice(-100).reverse(),
    metrics,
  };
}
