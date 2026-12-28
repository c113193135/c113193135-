import {
  AlignedBar,
  MovingAveragePoint,
  PriceAdjustmentStatus,
  alignByCommonTradingDates,
  buildMovingAverageSeries,
  calculateDrawdownSeries,
  calculateNullableAverage,
  computeCoreMetrics,
} from '../utils/financialMetrics';

export type DataMode = 'simulated' | 'csv' | 'realtime';
export type KnownStockSymbol = '2330.TW' | '2317.TW' | '0050.TW';
export type StockSymbol = string;

export interface StockMeta {
  symbol: StockSymbol;
  name: string;
  shortName: string;
  sector: string;
  color: string;
  description: string;
  tickDecimals: number;
}

export interface SyntheticStockConfig extends StockMeta {
  initialPrice: number;
  annualDrift: number;
  annualVolatility: number;
  marketBeta: number;
  baseVolumeLots: number; // 成交量單位：張（1,000 股）
}

export type RawBar = AlignedBar;

export interface StockDataset {
  sourceMode: 'simulated' | 'csv';
  sourceLabel: string;
  sourceDetail: string;
  priceAdjustment: PriceAdjustmentStatus;
  priceAdjustmentLabel: string;
  priceAdjustmentNote: string;
  catalog: StockMeta[];
  dates: string[];
  minDate: string;
  maxDate: string;
  hasVolume: boolean;
  hasOhlc: boolean;
  totalRows: number;
  data: Record<StockSymbol, RawBar[]>;
}

export interface StockMetrics {
  symbol: StockSymbol;
  name: string;
  color: string;
  tradingDays: number;
  startDate: string;
  endDate: string;
  startClose: number;
  endClose: number;
  priceChange: number;
  endingNormalizedIndex: number;
  cumulativeReturnPct: number | null;
  annualizedReturnPct: number | null;
  /** 日報酬率樣本標準差 × √252（%），資料不足時為 null */
  annualizedVolatilityPct: number | null;
  /** 最大回撤（正的損失幅度 %，例如 25.23 代表下跌 25.23%），資料不足時為 null */
  maxDrawdownPct: number | null;
  maxDrawdownPeakDate: string | null;
  maxDrawdownTroughDate: string | null;
  sharpeRatio: number | null;
  periodHigh: number;
  periodLow: number;
  avgVolumeLots: number | null;
  latestSma20: number | null;
  latestSma50: number | null;
  maSignal: '多頭排列' | '空頭排列' | '均線持平' | '資料不足';
}

export interface AnalysisResult {
  sourceMode: 'simulated' | 'csv';
  sourceLabel: string;
  priceAdjustment: PriceAdjustmentStatus;
  priceAdjustmentLabel: string;
  priceAdjustmentNote: string;
  startDate: string;
  endDate: string;
  commonTradingDays: number;
  validObservationCount: number;
  totalUnionDates: number;
  droppedNonCommonDatesCount: number;
  hasVolume: boolean;
  hasOhlc: boolean;
  symbols: StockSymbol[];
  catalogMap: Record<StockSymbol, StockMeta>;
  metrics: StockMetrics[];
  seriesBySymbol: Record<StockSymbol, MovingAveragePoint[]>;
  performanceRows: Array<Record<string, number | string>>;
  drawdownRows: Array<Record<string, number | string>>;
  portfolioSummary: {
    avgEndingIndex: number | null;
    avgCumulativeReturnPct: number | null;
    avgAnnualizedVolatilityPct: number | null;
    avgSharpeRatio: number | null;
    avgMaxDrawdownPct: number | null;
    bestReturnStock: StockMetrics | null;
    highestVolatilityStock: StockMetrics | null;
    worstDrawdownStock: StockMetrics | null;
    bestSharpeStock: StockMetrics | null;
  };
}

export const SYNTHETIC_SEED = 20260401;
export const RISK_FREE_RATE = 0.015; // 參考台灣一年期定存利率 1.50%
export const DATA_START_DATE = '2024-01-02';
export const DATA_END_DATE = '2026-12-24';

export const FALLBACK_SERIES_COLORS = [
  '#1D4ED8',
  '#B45309',
  '#0F766E',
  '#7C3AED',
  '#BE123C',
  '#0369A1',
  '#4338CA',
  '#4D7C0F',
];

export const STOCK_CATALOG: SyntheticStockConfig[] = [
  {
    symbol: '2330.TW',
    name: '台積電',
    shortName: '台積電',
    sector: '半導體晶圓代工',
    color: '#1D4ED8',
    description: '全球先進製程晶圓代工龍頭，權值占比最高。',
    initialPrice: 593.0,
    annualDrift: 0.24,
    annualVolatility: 0.27,
    marketBeta: 1.15,
    baseVolumeLots: 34500,
    tickDecimals: 0,
  },
  {
    symbol: '2317.TW',
    name: '鴻海',
    shortName: '鴻海',
    sector: '電子代工與伺服器',
    color: '#B45309',
    description: '大型電子製造服務商，受 AI 伺服器與消費電子循環影響。',
    initialPrice: 104.5,
    annualDrift: 0.19,
    annualVolatility: 0.31,
    marketBeta: 1.05,
    baseVolumeLots: 52000,
    tickDecimals: 1,
  },
  {
    symbol: '0050.TW',
    name: '元大台灣50',
    shortName: '台灣50',
    sector: '市值型 ETF',
    color: '#0F766E',
    description: '追蹤臺灣50指數，分散持有台股前五十大市值公司。',
    initialPrice: 134.8,
    annualDrift: 0.17,
    annualVolatility: 0.18,
    marketBeta: 0.96,
    baseVolumeLots: 14800,
    tickDecimals: 2,
  },
];

export const KNOWN_STOCK_META: Record<string, StockMeta> = {
  ...STOCK_CATALOG.reduce(
    (acc, meta) => {
      acc[meta.symbol] = meta;
      return acc;
    },
    {} as Record<string, StockMeta>,
  ),
  '2454.TW': {
    symbol: '2454.TW',
    name: '聯發科',
    shortName: '聯發科',
    sector: 'IC 設計',
    color: '#7C3AED',
    description: '台灣大型 IC 設計公司。',
    tickDecimals: 0,
  },
  '2308.TW': {
    symbol: '2308.TW',
    name: '台達電',
    shortName: '台達電',
    sector: '電源與自動化',
    color: '#0369A1',
    description: '電源管理與工業自動化領導廠。',
    tickDecimals: 1,
  },
  '0056.TW': {
    symbol: '0056.TW',
    name: '元大高股息',
    shortName: '高股息',
    sector: '高股息 ETF',
    color: '#BE123C',
    description: '追蹤臺灣高股息指數。',
    tickDecimals: 2,
  },
  '2881.TW': {
    symbol: '2881.TW',
    name: '富邦金',
    shortName: '富邦金',
    sector: '金融保險',
    color: '#4338CA',
    description: '台灣大型金融控股公司。',
    tickDecimals: 2,
  },
  '2882.TW': {
    symbol: '2882.TW',
    name: '國泰金',
    shortName: '國泰金',
    sector: '金融保險',
    color: '#4D7C0F',
    description: '台灣大型金融控股公司。',
    tickDecimals: 2,
  },
};

export function resolveStockMeta(symbol: string, colorIndex: number): StockMeta {
  const known = KNOWN_STOCK_META[symbol.toUpperCase()];
  if (known) return { ...known, symbol };
  return {
    symbol,
    name: symbol,
    shortName: symbol.replace(/\.TW$/i, ''),
    sector: 'CSV 自訂標的',
    color: FALLBACK_SERIES_COLORS[colorIndex % FALLBACK_SERIES_COLORS.length],
    description: '由使用者上傳之 CSV 檔案匯入。',
    tickDecimals: 2,
  };
}

export const STOCK_MAP: Record<StockSymbol, StockMeta> = KNOWN_STOCK_META;

export function getPriceAdjustmentMeta(status: PriceAdjustmentStatus, isSimulated = false): {
  label: string;
  note: string;
} {
  if (isSimulated) {
    return {
      label: '無真實除權息調整（合成序列）',
      note: '模擬資料不含真實公司股利發放與股票分割事件，僅供計算公式驗證與教學操作。',
    };
  }
  if (status === 'adjusted') {
    return {
      label: '已調整（含股利及分割還原）',
      note: '由使用者聲明價格已依股利與分割進行還原調整（例如 yfinance auto_adjust=True）。',
    };
  }
  if (status === 'unadjusted') {
    return {
      label: '未調整（原始收盤價）',
      note: '由使用者聲明為未還原股利之原始收盤價，遇除息或分割缺口時報酬率可能失真。',
    };
  }
  return {
    label: '未知（CSV 未聲明調整狀態）',
    note: 'CSV 僅含收盤價欄位無法自動判斷是否經股利及分割調整；若來自 yfinance auto_adjust=True 則屬已調整價格。',
  };
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomNormal(rng: () => number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildTradingDates(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  const current = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);

  const mockHolidays = new Set([
    '2024-01-01',
    '2024-02-08',
    '2024-02-09',
    '2024-02-12',
    '2024-02-13',
    '2024-02-14',
    '2024-04-04',
    '2024-04-05',
    '2024-05-01',
    '2024-06-10',
    '2024-09-17',
    '2024-10-10',
    '2025-01-01',
    '2025-01-27',
    '2025-01-28',
    '2025-01-29',
    '2025-01-30',
    '2025-01-31',
    '2025-02-28',
    '2025-04-03',
    '2025-04-04',
    '2025-05-01',
    '2025-05-30',
    '2025-10-06',
    '2025-10-10',
    '2026-01-01',
    '2026-02-16',
    '2026-02-17',
    '2026-02-18',
    '2026-02-19',
    '2026-02-20',
    '2026-02-27',
    '2026-04-03',
    '2026-04-06',
    '2026-05-01',
    '2026-06-19',
    '2026-09-25',
    '2026-10-09',
  ]);

  while (current <= end) {
    const day = current.getUTCDay();
    const iso = formatIsoDate(current);
    if (day !== 0 && day !== 6 && !mockHolidays.has(iso)) {
      dates.push(iso);
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function generateFullSyntheticDataset(): StockDataset {
  const rng = createSeededRng(SYNTHETIC_SEED);
  const dates = buildTradingDates(DATA_START_DATE, DATA_END_DATE);
  const dt = 1 / 252;

  const marketShocks = dates.map((_, idx) => {
    const cycle = Math.sin(idx / 38) * 0.0022 + Math.cos(idx / 85) * 0.0014;
    const z = randomNormal(rng);
    return cycle + z * (0.14 * Math.sqrt(dt));
  });

  const data: Record<StockSymbol, RawBar[]> = {};

  for (const meta of STOCK_CATALOG) {
    const bars: RawBar[] = [];
    let prevClose = meta.initialPrice;

    for (let i = 0; i < dates.length; i += 1) {
      const idioVol = Math.sqrt(
        Math.max(meta.annualVolatility ** 2 - (meta.marketBeta * 0.14) ** 2, 0.04 ** 2),
      );
      const driftTerm = (meta.annualDrift - 0.5 * meta.annualVolatility ** 2) * dt;
      const shock =
        meta.marketBeta * marketShocks[i] + randomNormal(rng) * idioVol * Math.sqrt(dt);
      const logReturn = Math.max(Math.min(driftTerm + shock, 0.092), -0.092);

      const rawClose = i === 0 ? meta.initialPrice : prevClose * Math.exp(logReturn);
      const close = Math.max(roundTo(rawClose, meta.tickDecimals), 10);

      const gap = randomNormal(rng) * 0.004 * prevClose;
      const open = Math.max(
        roundTo(i === 0 ? prevClose * 0.996 : prevClose + gap, meta.tickDecimals),
        10,
      );
      const intradaySpread = Math.abs(randomNormal(rng)) * 0.011 + 0.005;
      const high = roundTo(Math.max(open, close) * (1 + intradaySpread * 0.65), meta.tickDecimals);
      const low = Math.max(
        roundTo(Math.min(open, close) * (1 - intradaySpread * 0.65), meta.tickDecimals),
        9,
      );

      const absMove = i === 0 ? 0.008 : Math.abs((close - prevClose) / prevClose);
      const volMultiplier = 0.68 + rng() * 0.65 + absMove * 28;
      const volumeLots = Math.round(meta.baseVolumeLots * volMultiplier);

      bars.push({
        date: dates[i],
        open,
        high,
        low,
        close,
        volumeLots,
      });
      prevClose = close;
    }

    data[meta.symbol] = bars;
  }

  const adj = getPriceAdjustmentMeta('unknown', true);

  return {
    sourceMode: 'simulated',
    sourceLabel: '模擬資料',
    sourceDetail: `固定種子合成序列（Seed #${SYNTHETIC_SEED}）`,
    priceAdjustment: 'unknown',
    priceAdjustmentLabel: adj.label,
    priceAdjustmentNote: adj.note,
    catalog: STOCK_CATALOG,
    dates,
    minDate: dates[0],
    maxDate: dates[dates.length - 1],
    hasVolume: true,
    hasOhlc: true,
    totalRows: dates.length * STOCK_CATALOG.length,
    data,
  };
}

export const SYNTHETIC_DATASET = generateFullSyntheticDataset();
export const ALL_TRADING_DATES = SYNTHETIC_DATASET.dates;
export const MIN_DATE = SYNTHETIC_DATASET.minDate;
export const MAX_DATE = SYNTHETIC_DATASET.maxDate;

export interface DatePreset {
  id: string;
  label: string;
  getRange: (dates: string[]) => { startDate: string; endDate: string };
}

function getDateBeforeDays(dates: string[], days: number): string {
  const maxD = dates[dates.length - 1];
  const minD = dates[0];
  const end = new Date(`${maxD}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - days);
  const candidate = formatIsoDate(end);
  const found = dates.find((d) => d >= candidate);
  return found ?? minD;
}

export const DATE_PRESETS: DatePreset[] = [
  {
    id: '3m',
    label: '近 3 個月',
    getRange: (dates) => ({ startDate: getDateBeforeDays(dates, 92), endDate: dates[dates.length - 1] }),
  },
  {
    id: '6m',
    label: '近 6 個月',
    getRange: (dates) => ({ startDate: getDateBeforeDays(dates, 183), endDate: dates[dates.length - 1] }),
  },
  {
    id: '1y',
    label: '近 1 年',
    getRange: (dates) => ({ startDate: getDateBeforeDays(dates, 365), endDate: dates[dates.length - 1] }),
  },
  {
    id: 'ytd',
    label: '今年以來',
    getRange: (dates) => {
      const maxD = dates[dates.length - 1];
      const yearPrefix = `${maxD.slice(0, 4)}-`;
      const ytdStart = dates.find((d) => d.startsWith(yearPrefix)) ?? dates[0];
      return { startDate: ytdStart, endDate: maxD };
    },
  },
  {
    id: 'all',
    label: '全區間',
    getRange: (dates) => ({ startDate: dates[0], endDate: dates[dates.length - 1] }),
  },
];

/**
 * 執行完整的多標的金融分析：
 * 1. 嚴格取所有選取標的的「共同有效交易日期（交集）」，絕不補造資料。
 * 2. 計算起始值 = 100 標準化績效、累積報酬率、SMA20、SMA50、樣本標準差年化波動率、最大回撤（正值損失幅度）。
 * 3. 任何指標若樣本數不足，回傳 null（介面顯示「不適用」）。
 */
export function analyzeDataset(
  dataset: StockDataset,
  selectedSymbols: StockSymbol[],
  startDate: string,
  endDate: string,
): AnalysisResult | null {
  if (selectedSymbols.length === 0) return null;

  const catalogMap: Record<StockSymbol, StockMeta> = {};
  for (const item of dataset.catalog) {
    catalogMap[item.symbol] = item;
  }

  const orderedSymbols = dataset.catalog
    .map((m) => m.symbol)
    .filter((sym) => selectedSymbols.includes(sym));

  if (orderedSymbols.length === 0) return null;

  const alignment = alignByCommonTradingDates(
    dataset.data,
    orderedSymbols,
    startDate,
    endDate,
  );

  // 至少需要 2 個共同有效交易日才能呈現績效線段與報酬比較
  if (alignment.commonDates.length < 2) {
    return null;
  }

  const seriesBySymbol: Record<StockSymbol, MovingAveragePoint[]> = {};
  const drawdownBySymbol: Record<StockSymbol, ReturnType<typeof calculateDrawdownSeries>> = {};
  const metrics: StockMetrics[] = [];

  for (const sym of orderedSymbols) {
    const meta = catalogMap[sym];
    const alignedBars = alignment.alignedBarsBySymbol[sym];
    const maSeries = buildMovingAverageSeries(alignedBars);
    const core = computeCoreMetrics(alignedBars, RISK_FREE_RATE * 100);
    const ddSeries = calculateDrawdownSeries(
      alignment.alignedClosesBySymbol[sym],
      alignment.commonDates,
    );

    seriesBySymbol[sym] = maSeries;
    drawdownBySymbol[sym] = ddSeries;
    metrics.push({
      symbol: meta.symbol,
      name: meta.name,
      color: meta.color,
      tradingDays: core.tradingDays,
      startDate: core.startDate,
      endDate: core.endDate,
      startClose: core.startClose,
      endClose: core.endClose,
      priceChange: core.priceChange,
      endingNormalizedIndex: core.endingNormalizedIndex,
      cumulativeReturnPct: core.cumulativeReturnPct,
      annualizedReturnPct: core.annualizedReturnPct,
      annualizedVolatilityPct: core.annualizedVolatilityPct,
      maxDrawdownPct: core.maxDrawdown.maxDrawdownPct,
      maxDrawdownPeakDate: core.maxDrawdown.peakDate,
      maxDrawdownTroughDate: core.maxDrawdown.troughDate,
      sharpeRatio: core.sharpeRatio,
      periodHigh: core.periodHigh,
      periodLow: core.periodLow,
      avgVolumeLots: core.avgVolumeLots,
      latestSma20: core.latestSma20,
      latestSma50: core.latestSma50,
      maSignal: core.maSignal,
    });
  }

  const performanceRows = alignment.commonDates.map((date, idx) => {
    const row: Record<string, number | string> = { date };
    for (const sym of orderedSymbols) {
      const point = seriesBySymbol[sym][idx];
      row[`${sym}_return`] = Number(point.cumulativeReturnPct.toFixed(2));
      row[`${sym}_index`] = Number(point.normalizedIndex.toFixed(2));
      row[`${sym}_close`] = point.close;
    }
    return row;
  });

  const drawdownRows = alignment.commonDates.map((date, idx) => {
    const row: Record<string, number | string> = { date };
    for (const sym of orderedSymbols) {
      const dd = drawdownBySymbol[sym][idx];
      row[`${sym}_dd`] = Number(dd.drawdownLossPct.toFixed(2));
      row[`${sym}_peak`] = dd.peakPrice;
      row[`${sym}_peakDate`] = dd.peakDate;
      row[`${sym}_close`] = dd.close;
    }
    return row;
  });

  const validReturns = metrics.filter((m) => m.cumulativeReturnPct !== null);
  const validVols = metrics.filter((m) => m.annualizedVolatilityPct !== null);
  const validMdd = metrics.filter((m) => m.maxDrawdownPct !== null);
  const validSharpe = metrics.filter((m) => m.sharpeRatio !== null);

  return {
    sourceMode: dataset.sourceMode,
    sourceLabel: dataset.sourceLabel,
    priceAdjustment: dataset.priceAdjustment,
    priceAdjustmentLabel: dataset.priceAdjustmentLabel,
    priceAdjustmentNote: dataset.priceAdjustmentNote,
    startDate: alignment.commonDates[0],
    endDate: alignment.commonDates[alignment.commonDates.length - 1],
    commonTradingDays: alignment.commonDates.length,
    validObservationCount: alignment.commonDates.length * orderedSymbols.length,
    totalUnionDates: alignment.totalUnionDates,
    droppedNonCommonDatesCount: alignment.droppedNonCommonDatesCount,
    hasVolume: dataset.hasVolume,
    hasOhlc: dataset.hasOhlc,
    symbols: orderedSymbols,
    catalogMap,
    metrics,
    seriesBySymbol,
    performanceRows,
    drawdownRows,
    portfolioSummary: {
      avgEndingIndex: calculateNullableAverage(metrics.map((m) => m.endingNormalizedIndex)),
      avgCumulativeReturnPct: calculateNullableAverage(metrics.map((m) => m.cumulativeReturnPct)),
      avgAnnualizedVolatilityPct: calculateNullableAverage(
        metrics.map((m) => m.annualizedVolatilityPct),
      ),
      avgSharpeRatio: calculateNullableAverage(metrics.map((m) => m.sharpeRatio)),
      avgMaxDrawdownPct: calculateNullableAverage(metrics.map((m) => m.maxDrawdownPct)),
      bestReturnStock:
        validReturns.length > 0
          ? validReturns.reduce((best, cur) =>
              cur.cumulativeReturnPct! > best.cumulativeReturnPct! ? cur : best,
            )
          : null,
      highestVolatilityStock:
        validVols.length > 0
          ? validVols.reduce((hi, cur) =>
              cur.annualizedVolatilityPct! > hi.annualizedVolatilityPct! ? cur : hi,
            )
          : null,
      // 最大回撤現在為「正的損失幅度」，數值越大代表跌幅越深
      worstDrawdownStock:
        validMdd.length > 0
          ? validMdd.reduce((worst, cur) =>
              cur.maxDrawdownPct! > worst.maxDrawdownPct! ? cur : worst,
            )
          : null,
      bestSharpeStock:
        validSharpe.length > 0
          ? validSharpe.reduce((best, cur) =>
              cur.sharpeRatio! > best.sharpeRatio! ? cur : best,
            )
          : null,
    },
  };
}

export function runStockAnalysis(
  selectedSymbols: StockSymbol[],
  startDate: string,
  endDate: string,
): AnalysisResult | null {
  return analyzeDataset(SYNTHETIC_DATASET, selectedSymbols, startDate, endDate);
}
