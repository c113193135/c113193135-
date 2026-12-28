import {
  RawBar,
  StockDataset,
  StockMeta,
  formatIsoDate,
  getPriceAdjustmentMeta,
  resolveStockMeta,
} from '../data/syntheticStocks';

export const MAX_CSV_FILE_BYTES = 5 * 1024 * 1024; // 5 MB 上傳大小防護上限

export interface CsvParseError {
  line?: number;
  message: string;
}

export interface CsvParseResult {
  ok: boolean;
  dataset?: StockDataset;
  errors: CsvParseError[];
  totalErrorCount: number;
  summary?: {
    fileName: string;
    rowCount: number;
    symbols: string[];
    minDate: string;
    maxDate: string;
  };
}

/**
 * 簡易且嚴格的 RFC 4180 CSV 單行解析，支援引號包覆欄位與跳脫雙引號。
 */
function parseCsvLine(line: string): string[] | null {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      if (current.length > 0) {
        return null; // 引號未出現在欄位開頭
      }
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    return null; // 引號未閉合
  }

  fields.push(current.trim());
  return fields;
}

/**
 * 驗證是否為合法的 YYYY-MM-DD 真實西曆日期（拒絕 2026-02-30、2026-13-01、非標準格式等）。
 */
function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return formatIsoDate(dt) === value;
}

/**
 * 解析並嚴格驗證使用者上傳的 CSV。
 * 必填欄位：Date、Ticker、Close
 * 拒絕條件：空檔、缺欄位、格式錯誤、無效日期、空白代號、非正價格、重複 (Date, Ticker) 組合。
 */
export function parseAndValidateCsv(rawText: string, fileName: string): CsvParseResult {
  if (rawText.includes('\0')) {
    return {
      ok: false,
      errors: [{ message: '檔案包含無效的二進位控制字元，請確認上傳的是純文字 UTF-8 CSV 檔案。' }],
      totalErrorCount: 1,
    };
  }

  const cleaned = rawText.replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/);

  // 保留原始行號，過濾完全空白列
  const nonEmptyLines: Array<{ lineNum: number; text: string }> = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const text = rawLines[i];
    if (text.trim().length > 0) {
      nonEmptyLines.push({ lineNum: i + 1, text });
    }
  }

  if (nonEmptyLines.length === 0) {
    return {
      ok: false,
      errors: [{ message: '檔案內容為空，請確認 CSV 檔案包含標題列與股價資料。' }],
      totalErrorCount: 1,
    };
  }

  const headerLine = nonEmptyLines[0];
  const headerFields = parseCsvLine(headerLine.text);
  if (!headerFields) {
    return {
      ok: false,
      errors: [{ line: headerLine.lineNum, message: '標題列 CSV 引號格式錯誤，無法解析。' }],
      totalErrorCount: 1,
    };
  }

  const normalizedHeaders = headerFields.map((h) => h.trim().toLowerCase());
  const dateIdx = normalizedHeaders.indexOf('date');
  const tickerIdx = normalizedHeaders.indexOf('ticker');
  const closeIdx = normalizedHeaders.indexOf('close');
  const openIdx = normalizedHeaders.indexOf('open');
  const highIdx = normalizedHeaders.indexOf('high');
  const lowIdx = normalizedHeaders.indexOf('low');
  const volumeIdx = normalizedHeaders.indexOf('volume');

  const missingCols: string[] = [];
  if (dateIdx === -1) missingCols.push('Date');
  if (tickerIdx === -1) missingCols.push('Ticker');
  if (closeIdx === -1) missingCols.push('Close');

  if (missingCols.length > 0) {
    return {
      ok: false,
      errors: [
        {
          line: headerLine.lineNum,
          message: `缺少必要欄位：${missingCols.join('、')}（目前讀到欄位：${headerFields.join(', ') || '無'}）。`,
        },
      ],
      totalErrorCount: 1,
    };
  }

  const dataLines = nonEmptyLines.slice(1);
  if (dataLines.length === 0) {
    return {
      ok: false,
      errors: [{ message: 'CSV 僅包含標題列，沒有任何資料列（空資料）。' }],
      totalErrorCount: 1,
    };
  }

  const errors: CsvParseError[] = [];
  let totalErrorCount = 0;
  const maxShownErrors = 12;

  const pushError = (line: number, message: string) => {
    totalErrorCount += 1;
    if (errors.length < maxShownErrors) {
      errors.push({ line, message });
    }
  };

  const seenKeys = new Set<string>();
  const grouped: Record<
    string,
    Array<{ date: string; open: number; high: number; low: number; close: number; volumeLots: number | null }>
  > = {};
  const tickerOrder: string[] = [];
  let detectedVolume = false;
  let detectedOhlc = false;
  let validRowCount = 0;

  const parseOptionalPositive = (raw: string | undefined): number | null => {
    if (raw === undefined || raw === '') return null;
    const num = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) return null;
    return num;
  };

  for (const { lineNum, text } of dataLines) {
    const cols = parseCsvLine(text);
    if (!cols) {
      pushError(lineNum, 'CSV 引號格式錯誤，請檢查該列是否含有未閉合的雙引號。');
      continue;
    }

    if (cols.length < headerFields.length) {
      pushError(
        lineNum,
        `欄位數量不足（預期 ${headerFields.length} 欄，實際 ${cols.length} 欄）。`,
      );
      continue;
    }

    const rawDate = cols[dateIdx] ?? '';
    const rawTicker = (cols[tickerIdx] ?? '').trim().toUpperCase();
    const rawClose = (cols[closeIdx] ?? '').replace(/,/g, '').trim();

    let rowValid = true;

    if (!isValidIsoDate(rawDate)) {
      pushError(
        lineNum,
        `無效日期「${rawDate || '空白'}」，請使用有效的 YYYY-MM-DD 格式（例如 2026-01-05）。`,
      );
      rowValid = false;
    }

    if (!rawTicker) {
      pushError(lineNum, '股票代號 Ticker 不可為空白。');
      rowValid = false;
    }

    const closeNum = rawClose === '' ? NaN : Number(rawClose);
    if (!Number.isFinite(closeNum) || closeNum <= 0) {
      pushError(
        lineNum,
        `無效或非正價格 Close「${cols[closeIdx] || '空白'}」，必須為大於 0 的數字。`,
      );
      rowValid = false;
    }

    if (!rowValid) continue;

    const dupKey = `${rawDate}__${rawTicker}`;
    if (seenKeys.has(dupKey)) {
      pushError(lineNum, `重複的日期與代號組合（${rawDate} / ${rawTicker}）。`);
      continue;
    }
    seenKeys.add(dupKey);

    const optOpen = openIdx !== -1 ? parseOptionalPositive(cols[openIdx]) : null;
    const optHigh = highIdx !== -1 ? parseOptionalPositive(cols[highIdx]) : null;
    const optLow = lowIdx !== -1 ? parseOptionalPositive(cols[lowIdx]) : null;
    if (optOpen !== null && optHigh !== null && optLow !== null) {
      detectedOhlc = true;
    }

    let volumeLots: number | null = null;
    if (volumeIdx !== -1 && cols[volumeIdx] !== '') {
      const volNum = Number(cols[volumeIdx].replace(/,/g, ''));
      if (!Number.isFinite(volNum) || volNum < 0) {
        pushError(
          lineNum,
          `無效的成交量 Volume「${cols[volumeIdx]}」，若提供此欄必須為大於或等於 0 的數字。`,
        );
        continue;
      }
      volumeLots = Math.round(volNum);
      detectedVolume = true;
    }

    if (!grouped[rawTicker]) {
      grouped[rawTicker] = [];
      tickerOrder.push(rawTicker);
    }

    grouped[rawTicker].push({
      date: rawDate,
      open: optOpen ?? closeNum,
      high: optHigh ?? Math.max(optOpen ?? closeNum, closeNum),
      low: optLow ?? Math.min(optOpen ?? closeNum, closeNum),
      close: closeNum,
      volumeLots,
    });
    validRowCount += 1;
  }

  if (totalErrorCount > 0) {
    return {
      ok: false,
      errors,
      totalErrorCount,
    };
  }

  // 檢查每檔標的至少有 2 筆交易日資料，否則無法計算報酬與波動
  const insufficientTickers = tickerOrder.filter((sym) => grouped[sym].length < 2);
  if (insufficientTickers.length > 0) {
    return {
      ok: false,
      errors: insufficientTickers.map((sym) => ({
        message: `標的 ${sym} 僅有 ${grouped[sym].length} 筆資料，至少需要 2 個交易日才能計算報酬率與風險指標。`,
      })),
      totalErrorCount: insufficientTickers.length,
    };
  }

  const allDatesSet = new Set<string>();
  const data: Record<string, RawBar[]> = {};
  const catalog: StockMeta[] = [];

  tickerOrder.forEach((sym, idx) => {
    const sorted = [...grouped[sym]].sort((a, b) => a.date.localeCompare(b.date));
    data[sym] = sorted.map((bar) => {
      allDatesSet.add(bar.date);
      return bar;
    });
    catalog.push(resolveStockMeta(sym, idx));
  });

  const sortedDates = Array.from(allDatesSet).sort();
  const minDate = sortedDates[0];
  const maxDate = sortedDates[sortedDates.length - 1];
  const adj = getPriceAdjustmentMeta('unknown', false);

  const dataset: StockDataset = {
    sourceMode: 'csv',
    sourceLabel: 'CSV 上傳資料',
    sourceDetail: `${fileName}（共 ${validRowCount} 筆 · ${tickerOrder.length} 檔標的）`,
    priceAdjustment: 'unknown',
    priceAdjustmentLabel: adj.label,
    priceAdjustmentNote: adj.note,
    catalog,
    dates: sortedDates,
    minDate,
    maxDate,
    hasVolume: detectedVolume,
    hasOhlc: detectedOhlc,
    totalRows: validRowCount,
    data,
  };

  return {
    ok: true,
    dataset,
    errors: [],
    totalErrorCount: 0,
    summary: {
      fileName,
      rowCount: validRowCount,
      symbols: tickerOrder,
      minDate,
      maxDate,
    },
  };
}

/**
 * 產生示範用 CSV（欄位嚴格為 Date,Ticker,Close，多股票 2330.TW / 2317.TW / 0050.TW）。
 * 故意採用與模擬資料 Seed #20260401 明顯不同的價位與走勢，讓使用者上傳後可立即驗證圖表變化。
 */
export function buildDemoCsvContent(): string {
  const start = new Date('2026-07-01T00:00:00Z');
  const dates: string[] = [];
  const cur = new Date(start);
  while (dates.length < 95) {
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(formatIsoDate(cur));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  const lines: string[] = ['Date,Ticker,Close'];

  // 明確設計具教學對比性的走勢（與內建模擬資料完全不同）：
  // 2330.TW：穩健走高（約 1020 -> 1190）
  // 2317.TW：震盪盤跌（約 215 -> 192）
  // 0050.TW：溫和上升（約 188 -> 204）
  dates.forEach((date, i) => {
    const wave = Math.sin(i / 5) * 10 + Math.cos(i / 9) * 6;
    const p2330 = Math.round(1020 + i * 1.85 + wave * 1.4);
    const p2317 = Number((215.5 - i * 0.24 + Math.sin(i / 4) * 5.2 + Math.cos(i / 7) * 3.1).toFixed(1));
    const p0050 = Number((188.2 + i * 0.17 + Math.sin(i / 6) * 2.4).toFixed(2));
    lines.push(`${date},2330.TW,${p2330}`);
    lines.push(`${date},2317.TW,${p2317}`);
    lines.push(`${date},0050.TW,${p0050}`);
  });

  return lines.join('\r\n');
}

export function downloadDemoCsv(): void {
  const content = buildDemoCsvContent();
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '台股示範匯入_Date_Ticker_Close.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
