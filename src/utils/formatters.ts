import { StockMetrics } from '../data/syntheticStocks';

export const NOT_AVAILABLE_TEXT = '不適用';

export function formatPrice(value: number, decimals = 2): string {
  return value.toLocaleString('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSignedPercent(value: number, decimals = 2): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatPercent(value: number, decimals = 2): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatNullableSignedPercent(value: number | null, decimals = 2): string {
  return value === null ? NOT_AVAILABLE_TEXT : formatSignedPercent(value, decimals);
}

export function formatNullablePercent(value: number | null, decimals = 2): string {
  return value === null ? NOT_AVAILABLE_TEXT : formatPercent(value, decimals);
}

export function formatNullableNumber(value: number | null, decimals = 2): string {
  return value === null ? NOT_AVAILABLE_TEXT : formatPrice(value, decimals);
}

export function formatVolumeLots(value: number): string {
  return `${Math.round(value).toLocaleString('zh-TW')} 張`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  return `${isoDate.slice(5, 7)}/${isoDate.slice(8, 10)}`;
}

/**
 * 台灣股市色彩慣例：紅漲綠跌（務必同時搭配 ▲ / ▼ 符號與正負號避免純色辨識困難）。
 */
export function getTwChangeColorClass(value: number | null): string {
  if (value === null) return 'text-slate-400';
  if (value > 0.0001) return 'text-[#C81E1E]';
  if (value < -0.0001) return 'text-[#15803D]';
  return 'text-slate-600';
}

export function getTwDirectionPrefix(value: number | null): string {
  if (value === null) return '';
  if (value > 0.0001) return '▲ ';
  if (value < -0.0001) return '▼ ';
  return '';
}

/**
 * 防護試算表 CSV 公式注入：僅針對非純數字文字欄位，
 * 若以 =、+、-、@、Tab 或 CR 開頭，前置單引號避免被 Excel/Sheets 解析為公式。
 */
export function sanitizeCsvCell(cell: string | number): string {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '';
  }
  const str = String(cell);
  const isPlainNumber = /^-?\d+(\.\d+)?$/.test(str.trim());
  const safe =
    !isPlainNumber && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportComparisonCsv(
  metrics: StockMetrics[],
  startDate: string,
  endDate: string,
  sourceLabel = '模擬資料(Seed 20260401)',
  priceAdjustmentLabel = '未知',
): void {
  const headers = [
    '股票代號',
    '股票名稱',
    '資料來源',
    '價格調整狀態',
    '起始日期(共同對齊)',
    '結束日期(共同對齊)',
    '共同交易日數',
    '起始收盤(元)',
    '期末收盤(元)',
    '期末標準化指數(起點=100)',
    '累積報酬率(%)',
    '年化報酬率(%)',
    'SMA20',
    'SMA50',
    '年化波動率(樣本標準差x√252,%)',
    '最大回撤(正值損失幅度,%)',
    '回撤高點日期',
    '回撤低點日期',
    '夏普值',
    '平均日成交量(張)',
    'SMA20/SMA50排列狀態',
  ];

  const rows = metrics.map((m) => [
    m.symbol,
    m.name,
    sourceLabel,
    priceAdjustmentLabel,
    m.startDate,
    m.endDate,
    m.tradingDays,
    m.startClose.toFixed(2),
    m.endClose.toFixed(2),
    m.endingNormalizedIndex.toFixed(2),
    m.cumulativeReturnPct !== null ? m.cumulativeReturnPct.toFixed(2) : '不適用',
    m.annualizedReturnPct !== null ? m.annualizedReturnPct.toFixed(2) : '不適用',
    m.latestSma20 !== null ? m.latestSma20.toFixed(2) : '不適用',
    m.latestSma50 !== null ? m.latestSma50.toFixed(2) : '不適用',
    m.annualizedVolatilityPct !== null ? m.annualizedVolatilityPct.toFixed(2) : '不適用',
    m.maxDrawdownPct !== null ? m.maxDrawdownPct.toFixed(2) : '不適用',
    m.maxDrawdownPeakDate ?? '不適用',
    m.maxDrawdownTroughDate ?? '不適用',
    m.sharpeRatio !== null ? m.sharpeRatio.toFixed(2) : '不適用',
    m.avgVolumeLots !== null ? m.avgVolumeLots : '',
    m.maSignal,
  ]);

  const csvBody = [headers, ...rows]
    .map((line) => line.map((cell) => sanitizeCsvCell(cell)).join(','))
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const safeStart = startDate.replace(/[^0-9-]/g, '');
  const safeEnd = endDate.replace(/[^0-9-]/g, '');
  link.download = `台股比較分析_${safeStart}_${safeEnd}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
