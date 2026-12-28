export type PriceAdjustmentStatus = 'adjusted' | 'unadjusted' | 'unknown';

export interface AlignedBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeLots: number | null;
}

export interface CommonAlignmentResult {
  commonDates: string[];
  alignedBarsBySymbol: Record<string, AlignedBar[]>;
  alignedClosesBySymbol: Record<string, number[]>;
  totalUnionDates: number;
  droppedNonCommonDatesCount: number;
}

export interface MaxDrawdownResult {
  /** 最大回撤百分比，以「正的損失幅度」呈現（例如 25.23 代表下跌 25.23%），資料不足時為 null */
  maxDrawdownPct: number | null;
  peakDate: string | null;
  troughDate: string | null;
  peakPrice: number | null;
  troughPrice: number | null;
}

export interface CoreSeriesMetrics {
  tradingDays: number;
  startDate: string;
  endDate: string;
  startClose: number;
  endClose: number;
  priceChange: number;
  endingNormalizedIndex: number;
  cumulativeReturnPct: number | null;
  annualizedReturnPct: number | null;
  /** 日報酬率樣本標準差 (n-1) × √252 × 100，資料不足（< 3 交易日 / < 2 日報酬）時為 null */
  annualizedVolatilityPct: number | null;
  /** 相對歷史高點最大回撤（正值損失幅度 %），資料不足（< 2 交易日）時為 null */
  maxDrawdown: MaxDrawdownResult;
  /** 夏普值，若年化波動率不足或為 0 則為 null */
  sharpeRatio: number | null;
  /** 區間內最新 SMA20，資料不足（< 20 交易日）時為 null */
  latestSma20: number | null;
  /** 區間內最新 SMA50，資料不足（< 50 交易日）時為 null */
  latestSma50: number | null;
  periodHigh: number;
  periodLow: number;
  avgVolumeLots: number | null;
  maSignal: '多頭排列' | '空頭排列' | '均線持平' | '資料不足';
}

export interface MovingAveragePoint extends AlignedBar {
  sma20: number | null;
  sma50: number | null;
  normalizedIndex: number;
  cumulativeReturnPct: number;
}

export const TRADING_DAYS_PER_YEAR = 252;

/**
 * 依「共同有效交易日期（交集）」對齊多檔股票資料，絕不前向填補或補造缺值。
 */
export function alignByCommonTradingDates(
  seriesBySymbol: Record<string, AlignedBar[]>,
  symbols: string[],
  startDate: string,
  endDate: string,
): CommonAlignmentResult {
  const validMaps: Record<string, Map<string, AlignedBar>> = {};
  const unionDates = new Set<string>();

  for (const sym of symbols) {
    const map = new Map<string, AlignedBar>();
    const bars = seriesBySymbol[sym] ?? [];
    for (const bar of bars) {
      if (
        bar.date >= startDate &&
        bar.date <= endDate &&
        Number.isFinite(bar.close) &&
        bar.close > 0
      ) {
        map.set(bar.date, bar);
        unionDates.add(bar.date);
      }
    }
    validMaps[sym] = map;
  }

  const sortedUnion = Array.from(unionDates).sort();
  const commonDates = sortedUnion.filter((date) =>
    symbols.every((sym) => validMaps[sym].has(date)),
  );

  const alignedBarsBySymbol: Record<string, AlignedBar[]> = {};
  const alignedClosesBySymbol: Record<string, number[]> = {};

  for (const sym of symbols) {
    const bars = commonDates.map((date) => validMaps[sym].get(date)!);
    alignedBarsBySymbol[sym] = bars;
    alignedClosesBySymbol[sym] = bars.map((b) => b.close);
  }

  return {
    commonDates,
    alignedBarsBySymbol,
    alignedClosesBySymbol,
    totalUnionDates: sortedUnion.length,
    droppedNonCommonDatesCount: sortedUnion.length - commonDates.length,
  };
}

/**
 * 計算起始值 = 100 的標準化績效序列。
 */
export function calculateNormalizedIndex(closes: number[], baseValue = 100): number[] {
  if (closes.length === 0 || closes[0] <= 0) return [];
  const base = closes[0];
  return closes.map((price) => (price / base) * baseValue);
}

/**
 * 計算累積報酬率（%）：(期末 - 期初) / 期初 × 100。
 * 至少需要 2 個交易日，否則回傳 null（不適用）。
 */
export function calculateCumulativeReturnPct(closes: number[]): number | null {
  if (closes.length < 2 || closes[0] <= 0) return null;
  return ((closes[closes.length - 1] - closes[0]) / closes[0]) * 100;
}

/**
 * 計算簡單日報酬率序列：(P_t - P_{t-1}) / P_{t-1}。
 */
export function calculateDailyReturns(closes: number[]): number[] {
  if (closes.length < 2) return [];
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i += 1) {
    if (closes[i - 1] > 0) {
      returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
    }
  }
  return returns;
}

/**
 * 計算簡單移動平均線（SMA）：前 window - 1 期資料不足，嚴格回傳 null。
 */
export function calculateSMA(closes: number[], window: number): Array<number | null> {
  if (window <= 0) return closes.map(() => null);
  const result: Array<number | null> = [];
  let runningSum = 0;

  for (let i = 0; i < closes.length; i += 1) {
    runningSum += closes[i];
    if (i >= window) {
      runningSum -= closes[i - window];
    }
    if (i + 1 >= window) {
      result.push(runningSum / window);
    } else {
      result.push(null);
    }
  }
  return result;
}

/**
 * 計算樣本標準差（分母為 n - 1）。
 * 至少需要 2 筆觀察值，否則回傳 null。
 */
export function calculateSampleStdDev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const sumSq = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  return Math.sqrt(sumSq / (values.length - 1));
}

/**
 * 計算年化波動率（%）：日報酬率樣本標準差 × √252 × 100。
 * 至少需要 2 個日報酬率（即 3 個有效交易日），否則回傳 null（不適用）。
 */
export function calculateAnnualizedVolatilityPct(dailyReturns: number[]): number | null {
  const std = calculateSampleStdDev(dailyReturns);
  if (std === null) return null;
  return std * Math.sqrt(TRADING_DAYS_PER_YEAR) * 100;
}

/**
 * 計算價格相對歷史高點的最大回撤（Max Drawdown）。
 * 依需求以「正的損失幅度百分比」呈現（例如回撤 25.23% 回傳 +25.23）。
 * 至少需要 2 個交易日，否則回傳 null。
 */
export function calculateMaxDrawdown(closes: number[], dates: string[]): MaxDrawdownResult {
  if (closes.length < 2 || closes.length !== dates.length) {
    return {
      maxDrawdownPct: null,
      peakDate: null,
      troughDate: null,
      peakPrice: null,
      troughPrice: null,
    };
  }

  let runningPeak = closes[0];
  let runningPeakDate = dates[0];
  let maxLoss = 0; // 正數，範圍 [0, 1]
  let mddPeakDate = dates[0];
  let mddTroughDate = dates[0];
  let mddPeakPrice = closes[0];
  let mddTroughPrice = closes[0];

  for (let i = 1; i < closes.length; i += 1) {
    const price = closes[i];
    if (price >= runningPeak) {
      runningPeak = price;
      runningPeakDate = dates[i];
      continue;
    }
    const loss = (runningPeak - price) / runningPeak;
    if (loss > maxLoss) {
      maxLoss = loss;
      mddPeakDate = runningPeakDate;
      mddTroughDate = dates[i];
      mddPeakPrice = runningPeak;
      mddTroughPrice = price;
    }
  }

  return {
    maxDrawdownPct: maxLoss * 100,
    peakDate: mddPeakDate,
    troughDate: mddTroughDate,
    peakPrice: mddPeakPrice,
    troughPrice: mddTroughPrice,
  };
}

export interface DrawdownPoint {
  date: string;
  close: number;
  peakPrice: number;
  peakDate: string;
  /** 相對當期歷史高點的回撤幅度（正值 %，0 代表位於歷史新高） */
  drawdownLossPct: number;
}

/**
 * 計算每日回撤序列（正的損失幅度 %）。
 */
export function calculateDrawdownSeries(closes: number[], dates: string[]): DrawdownPoint[] {
  if (closes.length === 0 || closes.length !== dates.length) return [];
  const points: DrawdownPoint[] = [];
  let runningPeak = closes[0];
  let runningPeakDate = dates[0];

  for (let i = 0; i < closes.length; i += 1) {
    const price = closes[i];
    if (price >= runningPeak) {
      runningPeak = price;
      runningPeakDate = dates[i];
    }
    const lossPct = runningPeak > 0 ? ((runningPeak - price) / runningPeak) * 100 : 0;
    points.push({
      date: dates[i],
      close: price,
      peakPrice: runningPeak,
      peakDate: runningPeakDate,
      drawdownLossPct: lossPct,
    });
  }

  return points;
}

/**
 * 計算年化報酬率（CAGR %）。至少需要 1 個交易日間隔（2 個交易日）。
 */
export function calculateAnnualizedReturnPct(
  cumulativeReturnPct: number | null,
  tradingDaysCount: number,
): number | null {
  if (cumulativeReturnPct === null || tradingDaysCount < 2) return null;
  const intervals = tradingDaysCount - 1;
  const years = intervals / TRADING_DAYS_PER_YEAR;
  if (years <= 0) return null;
  const totalFactor = 1 + cumulativeReturnPct / 100;
  if (totalFactor <= 0) return -100;
  const cagr = (totalFactor ** (1 / years) - 1) * 100;
  if (!Number.isFinite(cagr)) return null;
  return cagr;
}

/**
 * 計算夏普值（Sharpe Ratio）= (年化報酬率 - 無風險利率) / 年化波動率。
 */
export function calculateSharpeRatio(
  annualizedReturnPct: number | null,
  annualizedVolatilityPct: number | null,
  riskFreeRatePct: number,
): number | null {
  if (
    annualizedReturnPct === null ||
    annualizedVolatilityPct === null ||
    annualizedVolatilityPct <= 1e-9
  ) {
    return null;
  }
  return (annualizedReturnPct - riskFreeRatePct) / annualizedVolatilityPct;
}

/**
 * 判斷 SMA20 與 SMA50 均線排列狀態。資料不足 50 日時誠實回傳「資料不足」。
 */
export function classifySmaSignal(
  latestSma20: number | null,
  latestSma50: number | null,
): CoreSeriesMetrics['maSignal'] {
  if (latestSma20 === null || latestSma50 === null) return '資料不足';
  if (latestSma20 > latestSma50) return '多頭排列';
  if (latestSma20 < latestSma50) return '空頭排列';
  return '均線持平';
}

/**
 * 將對齊後的單一標的序列轉成含 SMA20、SMA50、標準化指數與累積報酬的圖表點位。
 */
export function buildMovingAverageSeries(bars: AlignedBar[]): MovingAveragePoint[] {
  const closes = bars.map((b) => b.close);
  const sma20Series = calculateSMA(closes, 20);
  const sma50Series = calculateSMA(closes, 50);
  const normalizedSeries = calculateNormalizedIndex(closes, 100);

  return bars.map((bar, idx) => ({
    ...bar,
    sma20: sma20Series[idx],
    sma50: sma50Series[idx],
    normalizedIndex: normalizedSeries[idx] ?? 100,
    cumulativeReturnPct:
      bars[0].close > 0 ? ((bar.close - bars[0].close) / bars[0].close) * 100 : 0,
  }));
}

/**
 * 針對已完成共同交易日對齊之單一標的序列計算全部核心金融指標。
 */
export function computeCoreMetrics(
  bars: AlignedBar[],
  riskFreeRatePct: number,
): CoreSeriesMetrics {
  const n = bars.length;
  const dates = bars.map((b) => b.date);
  const closes = bars.map((b) => b.close);
  const startClose = closes[0];
  const endClose = closes[n - 1];
  const priceChange = endClose - startClose;

  const normalized = calculateNormalizedIndex(closes, 100);
  const endingNormalizedIndex = normalized[n - 1] ?? 100;
  const cumulativeReturnPct = calculateCumulativeReturnPct(closes);
  const dailyReturns = calculateDailyReturns(closes);
  const annualizedVolatilityPct = calculateAnnualizedVolatilityPct(dailyReturns);
  const annualizedReturnPct = calculateAnnualizedReturnPct(cumulativeReturnPct, n);
  const maxDrawdown = calculateMaxDrawdown(closes, dates);
  const sharpeRatio = calculateSharpeRatio(
    annualizedReturnPct,
    annualizedVolatilityPct,
    riskFreeRatePct,
  );

  const sma20Series = calculateSMA(closes, 20);
  const sma50Series = calculateSMA(closes, 50);
  const latestSma20 = sma20Series[n - 1] ?? null;
  const latestSma50 = sma50Series[n - 1] ?? null;

  let periodHigh = bars[0].high;
  let periodLow = bars[0].low;
  let totalVolume = 0;
  let volumeCount = 0;

  for (const bar of bars) {
    if (bar.high > periodHigh) periodHigh = bar.high;
    if (bar.low < periodLow) periodLow = bar.low;
    if (bar.volumeLots !== null) {
      totalVolume += bar.volumeLots;
      volumeCount += 1;
    }
  }

  return {
    tradingDays: n,
    startDate: dates[0],
    endDate: dates[n - 1],
    startClose,
    endClose,
    priceChange,
    endingNormalizedIndex,
    cumulativeReturnPct,
    annualizedReturnPct,
    annualizedVolatilityPct,
    maxDrawdown,
    sharpeRatio,
    latestSma20,
    latestSma50,
    periodHigh,
    periodLow,
    avgVolumeLots: volumeCount > 0 ? Math.round(totalVolume / volumeCount) : null,
    maSignal: classifySmaSignal(latestSma20, latestSma50),
  };
}

/**
 * 計算數值陣列之平均值，自動跳過 null；若無有效值則回傳 null。
 */
export function calculateNullableAverage(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}
