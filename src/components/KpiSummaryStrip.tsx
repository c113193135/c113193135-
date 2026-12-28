import { AnalysisResult } from '../data/syntheticStocks';
import {
  NOT_AVAILABLE_TEXT,
  formatNullablePercent,
  formatNullableSignedPercent,
  getTwChangeColorClass,
  getTwDirectionPrefix,
} from '../utils/formatters';

interface KpiSummaryStripProps {
  analysis: AnalysisResult;
  onSelectStockForMa: (symbol: AnalysisResult['symbols'][number]) => void;
}

export function KpiSummaryStrip({ analysis, onSelectStockForMa }: KpiSummaryStripProps) {
  const { portfolioSummary, commonTradingDays, droppedNonCommonDatesCount, symbols } = analysis;
  const {
    bestReturnStock,
    avgCumulativeReturnPct,
    avgEndingIndex,
    highestVolatilityStock,
    worstDrawdownStock,
    bestSharpeStock,
    avgAnnualizedVolatilityPct,
    avgSharpeRatio,
  } = portfolioSummary;

  return (
    <section aria-label="核心績效指標" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* KPI 1: 區間最佳報酬 */}
      <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <h2 className="font-medium text-slate-600">區間最佳報酬</h2>
          {bestReturnStock ? (
            <button
              type="button"
              onClick={() => onSelectStockForMa(bestReturnStock.symbol)}
              className="font-mono tabular-nums text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {bestReturnStock.symbol}
            </button>
          ) : (
            <span>{NOT_AVAILABLE_TEXT}</span>
          )}
        </div>
        <div
          className={`font-mono text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums ${getTwChangeColorClass(
            bestReturnStock?.cumulativeReturnPct ?? null,
          )}`}
        >
          {bestReturnStock && bestReturnStock.cumulativeReturnPct !== null ? (
            <>
              {getTwDirectionPrefix(bestReturnStock.cumulativeReturnPct)}
              {formatNullableSignedPercent(bestReturnStock.cumulativeReturnPct)}
            </>
          ) : (
            NOT_AVAILABLE_TEXT
          )}
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
          {bestReturnStock ? (
            <>
              <span className="font-medium text-slate-700">{bestReturnStock.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                期末指數 {bestReturnStock.endingNormalizedIndex.toFixed(2)}
              </span>
            </>
          ) : (
            <span>資料不足，無法計算</span>
          )}
        </div>
      </article>

      {/* KPI 2: 等權重平均報酬 */}
      <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <h2 className="font-medium text-slate-600">等權重平均報酬</h2>
          <span className="font-mono tabular-nums">{symbols.length} 檔標的</span>
        </div>
        <div
          className={`font-mono text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums ${getTwChangeColorClass(
            avgCumulativeReturnPct,
          )}`}
        >
          {avgCumulativeReturnPct !== null ? (
            <>
              {getTwDirectionPrefix(avgCumulativeReturnPct)}
              {formatNullableSignedPercent(avgCumulativeReturnPct)}
            </>
          ) : (
            NOT_AVAILABLE_TEXT
          )}
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
          <span className="font-mono tabular-nums">共同交易日 {commonTradingDays} 日</span>
          {droppedNonCommonDatesCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-mono tabular-nums">
                排除 {droppedNonCommonDatesCount} 日
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            均指數 {avgEndingIndex !== null ? avgEndingIndex.toFixed(2) : NOT_AVAILABLE_TEXT}
          </span>
        </div>
      </article>

      {/* KPI 3: 最高年化波動率 */}
      <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <h2 className="font-medium text-slate-600">最高年化波動率</h2>
          {highestVolatilityStock ? (
            <button
              type="button"
              onClick={() => onSelectStockForMa(highestVolatilityStock.symbol)}
              className="font-mono tabular-nums text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {highestVolatilityStock.symbol}
            </button>
          ) : (
            <span>資料不足</span>
          )}
        </div>
        <div
          className={`font-mono text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums ${
            highestVolatilityStock?.annualizedVolatilityPct != null
              ? 'text-slate-900'
              : 'text-slate-400'
          }`}
        >
          {formatNullablePercent(highestVolatilityStock?.annualizedVolatilityPct ?? null)}
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
          {highestVolatilityStock ? (
            <>
              <span className="font-medium text-slate-700">{highestVolatilityStock.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                平均 {formatNullablePercent(avgAnnualizedVolatilityPct)}
              </span>
            </>
          ) : (
            <span>至少需 3 個共同交易日</span>
          )}
        </div>
      </article>

      {/* KPI 4: 最大區間回撤（正的損失幅度） */}
      <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <h2 className="font-medium text-slate-600">最大回撤（損失幅度）</h2>
          {worstDrawdownStock ? (
            <button
              type="button"
              onClick={() => onSelectStockForMa(worstDrawdownStock.symbol)}
              className="font-mono tabular-nums text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {worstDrawdownStock.symbol}
            </button>
          ) : (
            <span>{NOT_AVAILABLE_TEXT}</span>
          )}
        </div>
        <div
          className={`font-mono text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums ${
            worstDrawdownStock?.maxDrawdownPct != null ? 'text-[#15803D]' : 'text-slate-400'
          }`}
        >
          {formatNullablePercent(worstDrawdownStock?.maxDrawdownPct ?? null)}
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
          {worstDrawdownStock ? (
            <>
              <span className="font-medium text-slate-700">{worstDrawdownStock.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                最佳夏普{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  {bestSharpeStock && bestSharpeStock.sharpeRatio !== null
                    ? `${bestSharpeStock.symbol} (${bestSharpeStock.sharpeRatio.toFixed(2)})`
                    : NOT_AVAILABLE_TEXT}
                </span>
              </span>
              {avgSharpeRatio !== null && (
                <span className="sr-only">平均夏普 {avgSharpeRatio.toFixed(2)}</span>
              )}
            </>
          ) : (
            <span>至少需 2 個共同交易日</span>
          )}
        </div>
      </article>
    </section>
  );
}
