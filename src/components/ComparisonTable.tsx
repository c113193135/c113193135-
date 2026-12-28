import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from 'lucide-react';
import { AnalysisResult, StockSymbol } from '../data/syntheticStocks';
import {
  NOT_AVAILABLE_TEXT,
  formatNullableNumber,
  formatNullablePercent,
  formatNullableSignedPercent,
  formatPrice,
  formatVolumeLots,
  getTwChangeColorClass,
  getTwDirectionPrefix,
} from '../utils/formatters';

interface ComparisonTableProps {
  analysis: AnalysisResult;
  onInspectMa: (symbol: StockSymbol) => void;
  onExportCsv: () => void;
}

type SortKey =
  | 'symbol'
  | 'startClose'
  | 'endClose'
  | 'endingNormalizedIndex'
  | 'cumulativeReturnPct'
  | 'latestSma20'
  | 'latestSma50'
  | 'annualizedVolatilityPct'
  | 'maxDrawdownPct'
  | 'sharpeRatio'
  | 'avgVolumeLots';

type SortDirection = 'asc' | 'desc';

export function ComparisonTable({
  analysis,
  onInspectMa,
  onExportCsv,
}: ComparisonTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('cumulativeReturnPct');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'symbol' ? 'asc' : 'desc');
    }
  };

  const sortedMetrics = useMemo(() => {
    const list = [...analysis.metrics];
    list.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === null && valB === null) return 0;
      if (valA === null) return 1;
      if (valB === null) return -1;
      let cmp = 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        cmp = valA.localeCompare(valB, 'zh-Hant');
      } else {
        cmp = Number(valA) - Number(valB);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [analysis.metrics, sortKey, sortDir]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
    );
  };

  const columns: Array<{ key: SortKey; label: string; align: 'left' | 'right' }> = [
    { key: 'symbol', label: '標的代號 / 名稱', align: 'left' },
    { key: 'startClose', label: '起始收盤', align: 'right' },
    { key: 'endClose', label: '期末收盤', align: 'right' },
    { key: 'endingNormalizedIndex', label: '期末指數(=100)', align: 'right' },
    { key: 'cumulativeReturnPct', label: '累積報酬', align: 'right' },
    { key: 'latestSma20', label: 'SMA20', align: 'right' },
    { key: 'latestSma50', label: 'SMA50', align: 'right' },
    { key: 'annualizedVolatilityPct', label: '年化波動率', align: 'right' },
    { key: 'maxDrawdownPct', label: '最大回撤(損失)', align: 'right' },
    { key: 'sharpeRatio', label: '夏普值', align: 'right' },
    { key: 'avgVolumeLots', label: '平均日量', align: 'right' },
  ];

  const { portfolioSummary } = analysis;

  return (
    <section
      id="comparison"
      aria-labelledby="comparison-table-title"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-20"
    >
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 id="comparison-table-title" className="text-base sm:text-lg font-semibold text-slate-900">
            標的風險與報酬比較表
          </h2>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-slate-700">{analysis.sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              共同有效交易日 {analysis.commonTradingDays} 日
            </span>
            <span aria-hidden="true">·</span>
            <span>價格調整：{analysis.priceAdjustmentLabel}</span>
            <span aria-hidden="true">·</span>
            <span>最大回撤以正值損失幅度呈現</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>下載比較表 CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[1040px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`py-3 px-3.5 whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSort(col.key)}
                    className={`inline-flex items-center gap-1 hover:text-slate-900 transition-colors cursor-pointer ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.label}</span>
                    {renderSortIcon(col.key)}
                  </button>
                </th>
              ))}
              <th scope="col" className="py-3 px-3.5 text-left whitespace-nowrap">
                均線狀態
              </th>
              <th scope="col" className="py-3 px-3.5 text-right whitespace-nowrap">
                操作
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {sortedMetrics.map((m) => {
              const meta = analysis.catalogMap[m.symbol];
              const decimals = meta?.tickDecimals ?? 2;
              const signalColor =
                m.maSignal === '多頭排列'
                  ? 'text-[#C81E1E]'
                  : m.maSignal === '空頭排列'
                  ? 'text-[#15803D]'
                  : 'text-slate-500';

              return (
                <tr key={m.symbol} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-3.5 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {m.symbol}
                      </span>
                      <span className="text-xs text-slate-500 mt-0.5">
                        {m.name} · {meta?.sector ?? '自訂標的'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatPrice(m.startClose, decimals)}
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatPrice(m.endClose, decimals)}
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {m.endingNormalizedIndex.toFixed(2)}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${getTwChangeColorClass(
                      m.cumulativeReturnPct,
                    )}`}
                  >
                    {m.cumulativeReturnPct !== null ? (
                      <>
                        {getTwDirectionPrefix(m.cumulativeReturnPct)}
                        {formatNullableSignedPercent(m.cumulativeReturnPct)}
                      </>
                    ) : (
                      NOT_AVAILABLE_TEXT
                    )}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.latestSma20 !== null ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {formatNullableNumber(m.latestSma20, 2)}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.latestSma50 !== null ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {formatNullableNumber(m.latestSma50, 2)}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.annualizedVolatilityPct !== null ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {formatNullablePercent(m.annualizedVolatilityPct)}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.maxDrawdownPct !== null ? 'text-[#15803D] font-medium' : 'text-slate-400'
                    }`}
                    title={
                      m.maxDrawdownPeakDate && m.maxDrawdownTroughDate
                        ? `高點 ${m.maxDrawdownPeakDate} → 低點 ${m.maxDrawdownTroughDate}`
                        : undefined
                    }
                  >
                    {formatNullablePercent(m.maxDrawdownPct)}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                      m.sharpeRatio !== null ? 'text-slate-800' : 'text-slate-400'
                    }`}
                  >
                    {m.sharpeRatio !== null ? m.sharpeRatio.toFixed(2) : NOT_AVAILABLE_TEXT}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.avgVolumeLots !== null ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {m.avgVolumeLots !== null ? formatVolumeLots(m.avgVolumeLots) : NOT_AVAILABLE_TEXT}
                  </td>
                  <td className={`py-3.5 px-3.5 text-xs font-medium whitespace-nowrap ${signalColor}`}>
                    {m.maSignal}
                  </td>
                  <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectMa(m.symbol)}
                      className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      檢視均線
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* 等權重平均摘要列 */}
          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-200 text-xs font-semibold text-slate-800">
              <td className="py-3 px-3.5 whitespace-nowrap">
                等權重平均（{analysis.symbols.length} 檔）
              </td>
              <td className="py-3 px-3.5 text-right font-mono text-slate-400">—</td>
              <td className="py-3 px-3.5 text-right font-mono text-slate-400">—</td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                {portfolioSummary.avgEndingIndex !== null
                  ? portfolioSummary.avgEndingIndex.toFixed(2)
                  : NOT_AVAILABLE_TEXT}
              </td>
              <td
                className={`py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${getTwChangeColorClass(
                  portfolioSummary.avgCumulativeReturnPct,
                )}`}
              >
                {formatNullableSignedPercent(portfolioSummary.avgCumulativeReturnPct)}
              </td>
              <td className="py-3 px-3.5 text-right font-mono text-slate-400">—</td>
              <td className="py-3 px-3.5 text-right font-mono text-slate-400">—</td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                {formatNullablePercent(portfolioSummary.avgAnnualizedVolatilityPct)}
              </td>
              <td
                className={`py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                  portfolioSummary.avgMaxDrawdownPct !== null ? 'text-[#15803D]' : 'text-slate-400'
                }`}
              >
                {formatNullablePercent(portfolioSummary.avgMaxDrawdownPct)}
              </td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                {portfolioSummary.avgSharpeRatio !== null
                  ? portfolioSummary.avgSharpeRatio.toFixed(2)
                  : NOT_AVAILABLE_TEXT}
              </td>
              <td className="py-3 px-3.5 text-right font-mono text-slate-400">—</td>
              <td className="py-3 px-3.5 text-slate-400">—</td>
              <td className="py-3 px-3.5 text-right text-slate-400">—</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
