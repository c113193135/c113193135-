import { SYNTHETIC_DATASET, analyzeDataset } from '../data/syntheticStocks';
import { parseAndValidateCsv } from '../utils/csvParser';
import {
  alignByCommonTradingDates,
  calculateAnnualizedReturnPct,
  calculateAnnualizedVolatilityPct,
  calculateCumulativeReturnPct,
  calculateDailyReturns,
  calculateDrawdownSeries,
  calculateMaxDrawdown,
  calculateNormalizedIndex,
  calculateSMA,
  calculateSampleStdDev,
} from '../utils/financialMetrics';
import { sanitizeCsvCell } from '../utils/formatters';

export type TestStatus = 'PASS' | 'FAIL' | 'NOT_RUN';
export type TestCategory = '指標公式' | 'CSV 驗證' | '邊界與對齊';

export interface TestCaseResult {
  id: string;
  category: TestCategory;
  name: string;
  inputSummary: string;
  expectedDisplay: string;
  actualDisplay: string;
  status: TestStatus;
  errorMessage?: string;
  durationMs: number | null;
}

export interface TestSuiteRunSummary {
  executedAt: string | null;
  totalDurationMs: number;
  passed: number;
  failed: number;
  notRun: number;
  results: TestCaseResult[];
}

interface TestDefinition {
  id: string;
  category: TestCategory;
  name: string;
  inputSummary: string;
  expectedDisplay: string;
  run: () => { passed: boolean; actualDisplay: string; errorMessage?: string };
}

const FIXED_PRICE_SERIES = [100, 120, 90, 108];
const FIXED_PRICE_DATES = ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07'];
const CONSECUTIVE_1_TO_50 = Array.from({ length: 50 }, (_, i) => i + 1);

function approxEqual(a: number | null, b: number, eps = 1e-9): boolean {
  return a !== null && Number.isFinite(a) && Math.abs(a - b) <= eps;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

const TEST_DEFINITIONS: TestDefinition[] = [
  {
    id: 'T01',
    category: '指標公式',
    name: '累積報酬率計算',
    inputSummary: '固定價格 [100, 120, 90, 108]',
    expectedDisplay: '8.00%',
    run: () => {
      const actual = calculateCumulativeReturnPct(FIXED_PRICE_SERIES);
      return {
        passed: approxEqual(actual, 8),
        actualDisplay: actual !== null ? `${actual.toFixed(2)}%` : 'null（不適用）',
      };
    },
  },
  {
    id: 'T02',
    category: '指標公式',
    name: '最大回撤計算（正值損失幅度）',
    inputSummary: '固定價格 [100, 120, 90, 108]（高點 120 → 低點 90）',
    expectedDisplay: '25.00%',
    run: () => {
      const res = calculateMaxDrawdown(FIXED_PRICE_SERIES, FIXED_PRICE_DATES);
      const passed =
        approxEqual(res.maxDrawdownPct, 25) &&
        res.peakDate === '2026-01-05' &&
        res.troughDate === '2026-01-06';
      return {
        passed,
        actualDisplay:
          res.maxDrawdownPct !== null
            ? `${res.maxDrawdownPct.toFixed(2)}%（${res.peakDate} → ${res.troughDate}）`
            : 'null（不適用）',
      };
    },
  },
  {
    id: 'T03',
    category: '指標公式',
    name: '標準化績效序列（起始值 = 100）',
    inputSummary: '固定價格 [100, 120, 90, 108]',
    expectedDisplay: '[100, 120, 90, 108]',
    run: () => {
      const actual = calculateNormalizedIndex(FIXED_PRICE_SERIES, 100);
      const expected = [100, 120, 90, 108];
      const passed =
        actual.length === expected.length &&
        expected.every((expVal, idx) => approxEqual(actual[idx], expVal));
      return {
        passed,
        actualDisplay: `[${actual.map((v) => Number(v.toFixed(6))).join(', ')}]`,
      };
    },
  },
  {
    id: 'T04',
    category: '指標公式',
    name: '第 20 日 SMA20 計算',
    inputSummary: '連續價格 1 至 50（索引 19 = 第 20 日）',
    expectedDisplay: '10.5',
    run: () => {
      const sma20 = calculateSMA(CONSECUTIVE_1_TO_50, 20);
      const actual = sma20[19];
      return {
        passed: approxEqual(actual, 10.5),
        actualDisplay: actual !== null ? String(Number(actual.toFixed(6))) : 'null（不適用）',
      };
    },
  },
  {
    id: 'T05',
    category: '指標公式',
    name: '第 50 日 SMA50 計算',
    inputSummary: '連續價格 1 至 50（索引 49 = 第 50 日）',
    expectedDisplay: '25.5',
    run: () => {
      const sma50 = calculateSMA(CONSECUTIVE_1_TO_50, 50);
      const actual = sma50[49];
      return {
        passed: approxEqual(actual, 25.5),
        actualDisplay: actual !== null ? String(Number(actual.toFixed(6))) : 'null（不適用）',
      };
    },
  },
  {
    id: 'T06',
    category: '指標公式',
    name: '每日回撤時間序列',
    inputSummary: '固定價格 [100, 120, 90, 108]',
    expectedDisplay: '[0%, 0%, 25%, 10%]',
    run: () => {
      const dd = calculateDrawdownSeries(FIXED_PRICE_SERIES, FIXED_PRICE_DATES).map(
        (p) => p.drawdownLossPct,
      );
      const expected = [0, 0, 25, 10];
      const passed =
        dd.length === expected.length &&
        expected.every((expVal, idx) => approxEqual(dd[idx], expVal));
      return {
        passed,
        actualDisplay: `[${dd.map((v) => `${Number(v.toFixed(4))}%`).join(', ')}]`,
      };
    },
  },
  {
    id: 'T07',
    category: '指標公式',
    name: '年化波動率（樣本標準差 n−1 × √252）',
    inputSummary: '價格 [100, 110, 99]（日報酬 [+10%, -10%]）',
    expectedDisplay: `${(Math.sqrt(0.02) * Math.sqrt(252) * 100).toFixed(2)}%`,
    run: () => {
      const rets = calculateDailyReturns([100, 110, 99]);
      const std = calculateSampleStdDev(rets);
      const vol = calculateAnnualizedVolatilityPct(rets);
      const expectedVol = Math.sqrt(0.02) * Math.sqrt(252) * 100;
      return {
        passed: approxEqual(std, Math.sqrt(0.02)) && approxEqual(vol, expectedVol, 1e-6),
        actualDisplay: vol !== null ? `${vol.toFixed(2)}%` : 'null（不適用）',
      };
    },
  },
  {
    id: 'T08',
    category: 'CSV 驗證',
    name: '空檔案 CSV 拒絕驗證',
    inputSummary: '空字串 ""',
    expectedDisplay: 'ok = false（回報空檔錯誤）',
    run: () => {
      const res = parseAndValidateCsv('', 'empty.csv');
      return {
        passed: !res.ok && res.errors.length > 0 && res.errors[0].message.includes('空'),
        actualDisplay: `ok = ${res.ok}（${res.errors[0]?.message ?? '無錯誤訊息'}）`,
      };
    },
  },
  {
    id: 'T09',
    category: 'CSV 驗證',
    name: '僅含標題列 CSV（空資料列）拒絕驗證',
    inputSummary: '"Date,Ticker,Close\\n"',
    expectedDisplay: 'ok = false（無資料列錯誤）',
    run: () => {
      const res = parseAndValidateCsv('Date,Ticker,Close\n', 'header_only.csv');
      return {
        passed: !res.ok && res.errors.length > 0 && res.errors[0].message.includes('沒有任何資料列'),
        actualDisplay: `ok = ${res.ok}（${res.errors[0]?.message ?? '無錯誤訊息'}）`,
      };
    },
  },
  {
    id: 'T10',
    category: 'CSV 驗證',
    name: '無效價格 CSV（0、負數、非數字）拒絕驗證',
    inputSummary: 'Close = [0, -50, abc]',
    expectedDisplay: 'ok = false（攔截 3 筆價格錯誤）',
    run: () => {
      const csv = [
        'Date,Ticker,Close',
        '2026-01-02,2330.TW,0',
        '2026-01-05,2330.TW,-50',
        '2026-01-06,2330.TW,abc',
      ].join('\n');
      const res = parseAndValidateCsv(csv, 'bad_price.csv');
      return {
        passed: !res.ok && res.totalErrorCount === 3,
        actualDisplay: `ok = ${res.ok}（共攔截 ${res.totalErrorCount} 筆錯誤）`,
      };
    },
  },
  {
    id: 'T11',
    category: 'CSV 驗證',
    name: '無效西曆日期 CSV 拒絕驗證',
    inputSummary: 'Date = 2026-02-30',
    expectedDisplay: 'ok = false（攔截無效日期）',
    run: () => {
      const csv = [
        'Date,Ticker,Close',
        '2026-02-30,2330.TW,1000',
        '2026-03-02,2330.TW,1010',
      ].join('\n');
      const res = parseAndValidateCsv(csv, 'bad_date.csv');
      return {
        passed:
          !res.ok &&
          res.errors.some((e) => e.message.includes('無效日期') && e.line === 2),
        actualDisplay: `ok = ${res.ok}（${res.errors[0]?.message ?? '無錯誤'}）`,
      };
    },
  },
  {
    id: 'T12',
    category: 'CSV 驗證',
    name: '重複日期與代號組合 CSV 拒絕驗證',
    inputSummary: '兩列皆為 2026-01-02 / 2330.TW',
    expectedDisplay: 'ok = false（攔截第 3 列重複組合）',
    run: () => {
      const csv = [
        'Date,Ticker,Close',
        '2026-01-02,2330.TW,1000',
        '2026-01-02,2330.TW,1005',
      ].join('\n');
      const res = parseAndValidateCsv(csv, 'duplicate.csv');
      return {
        passed:
          !res.ok &&
          res.errors.some((e) => e.message.includes('重複') && e.line === 3),
        actualDisplay: `ok = ${res.ok}（第 ${res.errors[0]?.line ?? '?'} 列：${res.errors[0]?.message ?? '無'}）`,
      };
    },
  },
  {
    id: 'T13',
    category: '邊界與對齊',
    name: 'SMA20／SMA50 前段資料不足回傳 null',
    inputSummary: '連續價格 1 至 50（檢查前 19 日 / 前 49 日）',
    expectedDisplay: 'SMA20 前 19 日 null · SMA50 前 49 日 null',
    run: () => {
      const sma20 = calculateSMA(CONSECUTIVE_1_TO_50, 20);
      const sma50 = calculateSMA(CONSECUTIVE_1_TO_50, 50);
      const null20 = sma20.slice(0, 19).filter((v) => v === null).length;
      const null50 = sma50.slice(0, 49).filter((v) => v === null).length;
      return {
        passed: null20 === 19 && null50 === 49,
        actualDisplay: `SMA20 前 ${null20} 日 null · SMA50 前 ${null50} 日 null`,
      };
    },
  },
  {
    id: 'T14',
    category: '邊界與對齊',
    name: '資料不足（2 個交易日）顯示不適用',
    inputSummary: '2330.TW、0050.TW（2026-12-23 ～ 2026-12-24）',
    expectedDisplay: '波動率 / SMA20 / SMA50 皆 null（資料不足）',
    run: () => {
      const res = analyzeDataset(
        SYNTHETIC_DATASET,
        ['2330.TW', '0050.TW'],
        '2026-12-23',
        '2026-12-24',
      );
      if (!res) {
        return { passed: false, actualDisplay: '回傳 null（預期應含 2 個交易日）' };
      }
      const m = res.metrics[0];
      const passed =
        res.commonTradingDays === 2 &&
        m.annualizedVolatilityPct === null &&
        m.latestSma20 === null &&
        m.latestSma50 === null &&
        m.maSignal === '資料不足';
      return {
        passed,
        actualDisplay: `${res.commonTradingDays} 日｜波動率=${m.annualizedVolatilityPct ?? 'null'}｜SMA20=${m.latestSma20 ?? 'null'}｜SMA50=${m.latestSma50 ?? 'null'}｜狀態=${m.maSignal}`,
      };
    },
  },
  {
    id: 'T15',
    category: '邊界與對齊',
    name: '日期篩選與共同有效交易日交集對齊',
    inputSummary: 'A:[1/1,1/2,1/5] B:[1/1,1/5,1/6] 篩選 1/1～1/5',
    expectedDisplay: '共同日期 [2026-01-01, 2026-01-05]（排除 1 日）',
    run: () => {
      const alignment = alignByCommonTradingDates(
        {
          A: [
            { date: '2026-01-01', open: 100, high: 100, low: 100, close: 100, volumeLots: null },
            { date: '2026-01-02', open: 102, high: 102, low: 102, close: 102, volumeLots: null },
            { date: '2026-01-05', open: 105, high: 105, low: 105, close: 105, volumeLots: null },
          ],
          B: [
            { date: '2026-01-01', open: 50, high: 50, low: 50, close: 50, volumeLots: null },
            { date: '2026-01-05', open: 45, high: 45, low: 45, close: 45, volumeLots: null },
            { date: '2026-01-06', open: 46, high: 46, low: 46, close: 46, volumeLots: null },
          ],
        },
        ['A', 'B'],
        '2026-01-01',
        '2026-01-05',
      );
      const passed =
        alignment.commonDates.length === 2 &&
        alignment.commonDates[0] === '2026-01-01' &&
        alignment.commonDates[1] === '2026-01-05' &&
        alignment.droppedNonCommonDatesCount === 1;
      return {
        passed,
        actualDisplay: `共同日期 [${alignment.commonDates.join(', ')}]（排除 ${alignment.droppedNonCommonDatesCount} 日）`,
      };
    },
  },
  {
    id: 'T16',
    category: '邊界與對齊',
    name: '日期篩選範圍連動指標重算',
    inputSummary: '2330.TW 近 3 個月 vs 近 1 年區間',
    expectedDisplay: '不同日期區間產生不同交易日數與報酬率',
    run: () => {
      const r3m = analyzeDataset(SYNTHETIC_DATASET, ['2330.TW'], '2026-09-23', '2026-12-24');
      const r1y = analyzeDataset(SYNTHETIC_DATASET, ['2330.TW'], '2025-12-24', '2026-12-24');
      if (!r3m || !r1y) {
        return { passed: false, actualDisplay: '回傳 null' };
      }
      const d3 = r3m.commonTradingDays;
      const d1 = r1y.commonTradingDays;
      const ret3 = r3m.metrics[0].cumulativeReturnPct;
      const ret1 = r1y.metrics[0].cumulativeReturnPct;
      const passed = d3 < d1 && ret3 !== null && ret1 !== null && Math.abs(ret3 - ret1) > 0.01;
      return {
        passed,
        actualDisplay: `3M=${d3}日 (${ret3?.toFixed(2)}%)｜1Y=${d1}日 (${ret1?.toFixed(2)}%)`,
      };
    },
  },
  {
    id: 'T17',
    category: 'CSV 驗證',
    name: '匯出 CSV 公式注入防護（保留負數）',
    inputSummary: "輸入 '=CMD|' /C calc'!A0' 與 '-12.34'",
    expectedDisplay: `"'=CMD|' /C calc'!A0" 與 "-12.34"`,
    run: () => {
      const dangerous = sanitizeCsvCell("=CMD|' /C calc'!A0");
      const numericNeg = sanitizeCsvCell('-12.34');
      const passed =
        dangerous === `"'=CMD|' /C calc'!A0"` && numericNeg === '"-12.34"';
      return {
        passed,
        actualDisplay: `${dangerous} 與 ${numericNeg}`,
      };
    },
  },
  {
    id: 'T18',
    category: 'CSV 驗證',
    name: '含二進位空字元（\\0）CSV 拒絕驗證',
    inputSummary: 'Date,Ticker,Close\\n2026-01-02,2330.TW,1000\\0',
    expectedDisplay: 'ok = false（攔截非純文字內容）',
    run: () => {
      const res = parseAndValidateCsv(
        'Date,Ticker,Close\n2026-01-02,2330.TW,1000\0',
        'binary.csv',
      );
      return {
        passed: !res.ok && res.errors.length > 0,
        actualDisplay: `ok = ${res.ok}（${res.errors[0]?.message ?? '無錯誤訊息'}）`,
      };
    },
  },
  {
    id: 'T19',
    category: 'CSV 驗證',
    name: '選填 Volume 欄位負數拒絕驗證',
    inputSummary: 'Date,Ticker,Close,Volume → Volume = -10',
    expectedDisplay: 'ok = false（攔截無效成交量）',
    run: () => {
      const csv = [
        'Date,Ticker,Close,Volume',
        '2026-01-02,2330.TW,1000,-10',
      ].join('\n');
      const res = parseAndValidateCsv(csv, 'bad_volume.csv');
      return {
        passed: !res.ok && res.errors.length > 0,
        actualDisplay: `ok = ${res.ok}（${res.errors[0]?.message ?? '無錯誤訊息'}）`,
      };
    },
  },
  {
    id: 'T20',
    category: '邊界與對齊',
    name: '極端短區間年化報酬率溢位防護',
    inputSummary: '累積報酬 +2000%、2 個交易日（避免 Infinity%）',
    expectedDisplay: 'null（不適用）',
    run: () => {
      const actual = calculateAnnualizedReturnPct(2000, 2);
      return {
        passed: actual === null,
        actualDisplay: actual === null ? 'null（不適用）' : String(actual),
      };
    },
  },
];

export function createNotRunSummary(): TestSuiteRunSummary {
  return {
    executedAt: null,
    totalDurationMs: 0,
    passed: 0,
    failed: 0,
    notRun: TEST_DEFINITIONS.length,
    results: TEST_DEFINITIONS.map((def) => ({
      id: def.id,
      category: def.category,
      name: def.name,
      inputSummary: def.inputSummary,
      expectedDisplay: def.expectedDisplay,
      actualDisplay: '未執行',
      status: 'NOT_RUN',
      durationMs: null,
    })),
  };
}

export function runVerificationSuite(): TestSuiteRunSummary {
  const suiteStart = nowMs();
  let passed = 0;
  let failed = 0;
  let notRun = 0;

  const results: TestCaseResult[] = TEST_DEFINITIONS.map((def) => {
    const start = nowMs();
    try {
      const outcome = def.run();
      const durationMs = Number((nowMs() - start).toFixed(3));
      if (outcome.passed) {
        passed += 1;
      } else {
        failed += 1;
      }
      return {
        id: def.id,
        category: def.category,
        name: def.name,
        inputSummary: def.inputSummary,
        expectedDisplay: def.expectedDisplay,
        actualDisplay: outcome.actualDisplay,
        status: outcome.passed ? 'PASS' : 'FAIL',
        errorMessage: outcome.errorMessage,
        durationMs,
      };
    } catch (err) {
      const durationMs = Number((nowMs() - start).toFixed(3));
      failed += 1;
      return {
        id: def.id,
        category: def.category,
        name: def.name,
        inputSummary: def.inputSummary,
        expectedDisplay: def.expectedDisplay,
        actualDisplay: '執行例外錯誤',
        status: 'FAIL',
        errorMessage: err instanceof Error ? err.message : String(err),
        durationMs,
      };
    }
  });

  const executedAt = new Date().toLocaleString('zh-TW', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return {
    executedAt,
    totalDurationMs: Number((nowMs() - suiteStart).toFixed(2)),
    passed,
    failed,
    notRun,
    results,
  };
}
